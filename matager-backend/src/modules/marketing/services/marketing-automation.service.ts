import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { MailService } from '../../mail/mail.service';
import { assertSafeWebhookTargetUrl } from '../../ecosystem/services/webhook-dispatcher.service';
import {
  AutomationNode,
  AutomationTriggerType,
  MarketingAutomationDocument,
  MarketingAutomationRunDocument,
  MarketingConsentDocument,
} from '../marketing.types';
import { CreateAutomationDto } from '../dto/marketing.dto';

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`;
}

function readPath(obj: Record<string, unknown>, path?: string): unknown {
  if (!path) return undefined;
  return path.split('.').reduce<unknown>((acc, k) => {
    if (acc && typeof acc === 'object' && k in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[k];
    }
    return undefined;
  }, obj);
}

function evalNodeCondition(node: AutomationNode, payload: Record<string, unknown>): boolean {
  const actual = readPath(payload, node.field);
  const target = node.value;
  switch (node.operator) {
    case 'eq':
      return actual === target;
    case 'neq':
      return actual !== target;
    case 'gt':
      return Number(actual) > Number(target);
    case 'gte':
      return Number(actual) >= Number(target);
    case 'lt':
      return Number(actual) < Number(target);
    case 'lte':
      return Number(actual) <= Number(target);
    case 'contains':
      return String(actual || '').toLowerCase().includes(String(target || '').toLowerCase());
    default:
      return true;
  }
}

@Injectable()
export class MarketingAutomationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MarketingAutomationService.name);
  private schedulerTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly firestore: FirestoreService,
    private readonly mail: MailService,
  ) {}

  onModuleInit() {
    // Reliable backend interval runner for persisted WAITING_DELAY automation runs
    // Does not rely on any browser session being open.
    if (process.env.NODE_ENV !== 'test') {
      this.schedulerTimer = setInterval(() => {
        void this.processDueDelayedRuns().catch((err) => {
          this.logger.warn(`Delayed automation sweep error: ${err?.message || err}`);
        });
      }, 60_000);
      this.schedulerTimer.unref?.();
    }
  }

  onModuleDestroy() {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  async createAutomation(
    storeId: string,
    userId: string,
    dto: CreateAutomationDto,
  ): Promise<MarketingAutomationDocument> {
    if (!dto.nodes || dto.nodes.length === 0) {
      throw new BadRequestException('Automation workflow must contain at least one node');
    }
    if (dto.nodes.length > 25) {
      throw new BadRequestException('Automation workflow cannot exceed 25 nodes');
    }

    // Validate webhook URLs upfront
    for (const node of dto.nodes) {
      if (node.kind === 'action' && node.actionType === 'trigger_webhook' && node.webhookUrl) {
        assertSafeWebhookTargetUrl(node.webhookUrl);
      }
    }

    const id = genId('mauto');
    return this.firestore.create<MarketingAutomationDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AUTOMATIONS,
      {
        id,
        storeId,
        nameEn: dto.nameEn.trim(),
        nameAr: dto.nameAr.trim(),
        trigger: dto.trigger,
        active: dto.active ?? true,
        nodes: dto.nodes,
        maxExecutionsPerCustomerPerDay: dto.maxExecutionsPerCustomerPerDay ?? 3,
        stats: {
          totalRuns: 0,
          completedRuns: 0,
          failedRuns: 0,
          skippedRuns: 0,
        },
        createdBy: userId,
      } as MarketingAutomationDocument,
      id,
    );
  }

  async listAutomations(storeId: string) {
    const items = await this.firestore.query<MarketingAutomationDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AUTOMATIONS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 100 },
    );
    return items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  async toggleAutomation(storeId: string, automationId: string, active: boolean) {
    const auto = await this.firestore.getById<MarketingAutomationDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AUTOMATIONS,
      automationId,
    );
    if (!auto || auto.storeId !== storeId) {
      throw new NotFoundException('Marketing automation not found');
    }
    await this.firestore.update<MarketingAutomationDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AUTOMATIONS,
      automationId,
      { active },
    );
    return { ...auto, active };
  }

  async listRuns(storeId: string, automationId?: string) {
    const runs = await this.firestore.query<MarketingAutomationRunDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AUTOMATION_RUNS,
      { filters: [{ field: 'storeId', op: '==', value: storeId }], limit: 150 },
    );
    const filtered = automationId ? runs.filter((r) => r.automationId === automationId) : runs;
    return filtered.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  /**
   * Triggers matching active automations for a store event with duplicate & loop protection.
   */
  async dispatchTrigger(params: {
    storeId: string;
    trigger: AutomationTriggerType;
    eventId: string;
    customerEmail?: string;
    payload: Record<string, unknown>;
  }): Promise<MarketingAutomationRunDocument[]> {
    const automations = await this.firestore.query<MarketingAutomationDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AUTOMATIONS,
      { filters: [{ field: 'storeId', op: '==', value: params.storeId }], limit: 100 },
    );
    const activeMatching = automations.filter((a) => a.active && a.trigger === params.trigger);
    const runs: MarketingAutomationRunDocument[] = [];

    for (const auto of activeMatching) {
      const run = await this.executeAutomation(auto, params.eventId, params.customerEmail, params.payload);
      if (run) runs.push(run);
    }
    return runs;
  }

  async testAutomation(
    storeId: string,
    automationId: string,
    customerEmail: string | undefined,
    payload: Record<string, unknown>,
  ): Promise<MarketingAutomationRunDocument> {
    const auto = await this.firestore.getById<MarketingAutomationDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AUTOMATIONS,
      automationId,
    );
    if (!auto || auto.storeId !== storeId) {
      throw new NotFoundException('Marketing automation not found');
    }
    const run = await this.executeAutomation(auto, `test_${Date.now()}`, customerEmail, payload);
    return run!;
  }

  private async executeAutomation(
    auto: MarketingAutomationDocument,
    eventId: string,
    customerEmail: string | undefined,
    payload: Record<string, unknown>,
  ): Promise<MarketingAutomationRunDocument | null> {
    const idempotencyKey = `${auto.id}:${eventId}`;
    const existing = await this.firestore.findOne<MarketingAutomationRunDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AUTOMATION_RUNS,
      'idempotencyKey',
      idempotencyKey,
    );
    if (existing) {
      // Prevent duplicate execution for the same event
      return existing;
    }

    // Frequency cap / loop prevention per customer per 24h
    if (customerEmail) {
      const normalized = customerEmail.trim().toLowerCase();
      const recentRuns = await this.firestore.query<MarketingAutomationRunDocument>(
        FIRESTORE_COLLECTIONS.MARKETING_AUTOMATION_RUNS,
        { filters: [{ field: 'automationId', op: '==', value: auto.id }], limit: 100 },
      );
      const dayAgoMs = Date.now() - 86400 * 1000;
      const countToday = recentRuns.filter(
        (r) =>
          r.customerEmail === normalized &&
          r.createdAt &&
          new Date(r.createdAt).getTime() >= dayAgoMs,
      ).length;
      if (countToday >= (auto.maxExecutionsPerCustomerPerDay || 3)) {
        const skipId = genId('mrun');
        return this.firestore.create<MarketingAutomationRunDocument>(
          FIRESTORE_COLLECTIONS.MARKETING_AUTOMATION_RUNS,
          {
            id: skipId,
            automationId: auto.id,
            storeId: auto.storeId,
            trigger: auto.trigger,
            idempotencyKey,
            customerEmail: normalized,
            payload,
            status: 'SKIPPED',
            currentNodeIndex: 0,
            nextRunAt: null,
            stepResults: [
              {
                nodeId: 'frequency_cap',
                kind: 'guard',
                status: 'SKIPPED',
                message: 'Customer daily execution cap reached (loop protection)',
                at: new Date().toISOString(),
              },
            ],
            errorMessage: null,
          } as MarketingAutomationRunDocument,
          skipId,
        );
      }
    }

    const runId = genId('mrun');
    const initialRun = await this.firestore.create<MarketingAutomationRunDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AUTOMATION_RUNS,
      {
        id: runId,
        automationId: auto.id,
        storeId: auto.storeId,
        trigger: auto.trigger,
        idempotencyKey,
        customerEmail: customerEmail?.trim().toLowerCase() || null,
        payload,
        status: 'PENDING',
        currentNodeIndex: 0,
        nextRunAt: null,
        stepResults: [],
        errorMessage: null,
      } as unknown as MarketingAutomationRunDocument,
      runId,
    );

    return this.advanceRun(auto, initialRun);
  }

  async processDueDelayedRuns(): Promise<number> {
    const waiting = await this.firestore.query<MarketingAutomationRunDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AUTOMATION_RUNS,
      { filters: [{ field: 'status', op: '==', value: 'WAITING_DELAY' }], limit: 50 },
    );
    const nowMs = Date.now();
    let processed = 0;
    for (const run of waiting) {
      if (run.nextRunAt && new Date(run.nextRunAt).getTime() <= nowMs) {
        const auto = await this.firestore.getById<MarketingAutomationDocument>(
          FIRESTORE_COLLECTIONS.MARKETING_AUTOMATIONS,
          run.automationId,
        );
        if (auto && auto.active) {
          await this.advanceRun(auto, run);
          processed++;
        }
      }
    }
    return processed;
  }

  private async advanceRun(
    auto: MarketingAutomationDocument,
    run: MarketingAutomationRunDocument,
  ): Promise<MarketingAutomationRunDocument> {
    const stepResults = [...(run.stepResults || [])];
    let status: MarketingAutomationRunDocument['status'] = 'COMPLETED';
    let nextRunAt: string | null = null;
    let errorMessage: string | null = null;
    let idx = run.currentNodeIndex || 0;

    // Check customer suppression before sending any marketing message
    let isSuppressed = false;
    if (run.customerEmail) {
      const consents = await this.firestore.query<MarketingConsentDocument>(
        FIRESTORE_COLLECTIONS.MARKETING_CONSENTS,
        { filters: [{ field: 'storeId', op: '==', value: auto.storeId }], limit: 250 },
      );
      const match = consents.find((c) => c.email === run.customerEmail);
      if (match?.suppressed || (match && !match.emailOptIn)) {
        isSuppressed = true;
      }
    }

    for (; idx < auto.nodes.length; idx++) {
      const node = auto.nodes[idx];
      const nowIso = new Date().toISOString();

      if (node.kind === 'condition') {
        const passed = evalNodeCondition(node, run.payload);
        stepResults.push({
          nodeId: node.id,
          kind: 'condition',
          status: passed ? 'OK' : 'SKIPPED',
          message: passed
            ? `Condition passed (${node.field} ${node.operator} ${String(node.value)})`
            : `Condition not met (${node.field} ${node.operator} ${String(node.value)})`,
          at: nowIso,
        });
        if (!passed) {
          status = 'SKIPPED';
          break;
        }
        continue;
      }

      if (node.kind === 'delay') {
        const mins = Math.max(1, Math.min(43200, Number(node.delayMinutes) || 15));
        nextRunAt = new Date(Date.now() + mins * 60 * 1000).toISOString();
        status = 'WAITING_DELAY';
        stepResults.push({
          nodeId: node.id,
          kind: 'delay',
          status: 'WAITING',
          message: `Scheduled delay for ${mins} minute(s) until ${nextRunAt}`,
          at: nowIso,
        });
        idx++;
        break;
      }

      if (node.kind === 'action') {
        if (node.actionType === 'send_email') {
          if (!run.customerEmail) {
            stepResults.push({
              nodeId: node.id,
              kind: 'action',
              status: 'SKIPPED',
              message: 'No customerEmail in event payload',
              at: nowIso,
            });
            continue;
          }
          if (isSuppressed) {
            stepResults.push({
              nodeId: node.id,
              kind: 'action',
              status: 'SKIPPED',
              message: 'Customer opted out or suppressed',
              at: nowIso,
            });
            continue;
          }
          try {
            await this.mail.send({
              to: run.customerEmail,
              subject: node.subjectEn || auto.nameEn,
              html: `<p>${node.messageEn || auto.nameEn}</p>`,
              text: node.messageEn || auto.nameEn,
              dedupKey: `auto:${run.id}:${node.id}`,
            });
            stepResults.push({
              nodeId: node.id,
              kind: 'action',
              status: 'OK',
              message: `Sent email to ${run.customerEmail}`,
              at: nowIso,
            });
          } catch (err: any) {
            status = 'FAILED';
            errorMessage = String(err?.message || 'Email delivery failed');
            stepResults.push({
              nodeId: node.id,
              kind: 'action',
              status: 'FAILED',
              message: errorMessage,
              at: nowIso,
            });
            break;
          }
        } else if (node.actionType === 'trigger_webhook' && node.webhookUrl) {
          try {
            assertSafeWebhookTargetUrl(node.webhookUrl);
            const res = await fetch(node.webhookUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                automationId: auto.id,
                storeId: auto.storeId,
                trigger: auto.trigger,
                payload: run.payload,
              }),
            });
            stepResults.push({
              nodeId: node.id,
              kind: 'action',
              status: res.ok ? 'OK' : 'FAILED',
              message: `Webhook HTTP ${res.status}`,
              at: nowIso,
            });
          } catch (err: any) {
            status = 'FAILED';
            errorMessage = String(err?.message || 'Webhook failed');
            stepResults.push({
              nodeId: node.id,
              kind: 'action',
              status: 'FAILED',
              message: errorMessage,
              at: nowIso,
            });
            break;
          }
        } else {
          stepResults.push({
            nodeId: node.id,
            kind: 'action',
            status: 'OK',
            message: `Recorded action ${node.actionType || 'custom'}`,
            at: nowIso,
          });
        }
      }
    }

    await this.firestore.update<MarketingAutomationRunDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AUTOMATION_RUNS,
      run.id,
      {
        status,
        currentNodeIndex: idx,
        nextRunAt,
        stepResults,
        errorMessage,
      },
    );

    await this.firestore.update<MarketingAutomationDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AUTOMATIONS,
      auto.id,
      {
        stats: {
          totalRuns: (auto.stats?.totalRuns || 0) + (run.currentNodeIndex === 0 ? 1 : 0),
          completedRuns: (auto.stats?.completedRuns || 0) + (status === 'COMPLETED' ? 1 : 0),
          failedRuns: (auto.stats?.failedRuns || 0) + (status === 'FAILED' ? 1 : 0),
          skippedRuns: (auto.stats?.skippedRuns || 0) + (status === 'SKIPPED' ? 1 : 0),
        },
      },
    );

    return (await this.firestore.getById<MarketingAutomationRunDocument>(
      FIRESTORE_COLLECTIONS.MARKETING_AUTOMATION_RUNS,
      run.id,
    ))!;
  }
}
