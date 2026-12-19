import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuditModule } from './common/audit/audit.module';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './modules/auth/auth.module';
import { DriverModule } from './modules/driver/driver.module';
import { EmergenciesModule } from './modules/emergencies/emergencies.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ParentModule } from './modules/parent/parent.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { RoutesModule } from './modules/routes/routes.module';
import { SchoolModule } from './modules/school/school.module';
import { SuperAdminModule } from './modules/super-admin/super-admin.module';
import { TrackingModule } from './modules/tracking/tracking.module';
import { TripsModule } from './modules/trips/trips.module';
import { VendorModule } from './modules/vendor/vendor.module';

@Module({
  imports: [
    JwtModule.register({
      global: true,
      secret:
        process.env.JWT_SECRET ||
        'sme-local-dev-secret-key-school-mobility-2026',
      signOptions: { expiresIn: '24h' },
    }),
    DatabaseModule,
    AuditModule,
    RealtimeModule,
    NotificationsModule,
    EmergenciesModule,
    AuthModule,
    DriverModule,
    ParentModule,
    RoutesModule,
    TripsModule,
    TrackingModule,
    SchoolModule,
    VendorModule,
    SuperAdminModule,
  ],
})
export class AppModule {}
