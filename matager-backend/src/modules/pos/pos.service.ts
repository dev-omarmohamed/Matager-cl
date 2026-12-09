import { Injectable } from '@nestjs/common';
import { PosShiftService } from './services/pos-shift.service';
import { PosTerminalService } from './services/pos-terminal.service';

/**
 * Backward-compatible facade over PosTerminalService & PosShiftService.
 */
@Injectable()
export class PosService {
  constructor(
    private readonly terminals: PosTerminalService,
    private readonly shifts: PosShiftService,
  ) {}

  listTerminals(storeId: string) {
    return this.terminals.listTerminals(storeId);
  }

  getActiveShift(storeId: string, terminalId: string) {
    return this.shifts.getActiveShift(storeId, terminalId);
  }
}
