import { Global, Module } from '@nestjs/common';
import { FirebaseAdminService } from './firebase-admin.service';
import { FirestoreService } from './firestore.service';

@Global()
@Module({
  providers: [FirebaseAdminService, FirestoreService],
  exports: [FirebaseAdminService, FirestoreService],
})
export class FirebaseModule {}
