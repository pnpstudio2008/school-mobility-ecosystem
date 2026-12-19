import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { runMigrations } from '../src/database/migrate';
import { runSeed } from '../src/database/seed';

describe('School Mobility Ecosystem — End-to-End Backend & Security Suite', () => {
  let app: INestApplication;
  let db: DatabaseService;

  let driver1Token: string;
  let driver2Token: string;
  let parent1Token: string;
  let parent2Token: string;
  let schoolToken: string;
  let vendorToken: string;
  let superAdminToken: string;

  const morningRouteA = '80000000-0000-4000-8000-000000000001';
  const afternoonRouteA = '80000000-0000-4000-8000-000000000002';
  const studentAarav = '70000000-0000-4000-8000-000000000001';
  const studentDiya = '70000000-0000-4000-8000-000000000002';
  const studentKabir = '70000000-0000-4000-8000-000000000003';
  const studentMeera = '70000000-0000-4000-8000-000000000004';

  let activeMorningTripId: string;
  let aaravPickupEventId: string;

  before(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    db = app.get(DatabaseService);
    await runMigrations(db.getPool());
    await runSeed(db.getPool());

    const login = async (email: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email, password: 'Password@123' })
        .expect(201);
      return res.body.accessToken as string;
    };

    driver1Token = await login('driver1@safewheels.in');
    driver2Token = await login('driver2@safewheels.in');
    parent1Token = await login('parent1@schoolmobility.in');
    parent2Token = await login('parent2@schoolmobility.in');
    schoolToken = await login('school@sunrise.edu.in');
    vendorToken = await login('vendor@safewheels.in');
    superAdminToken = await login('superadmin@schoolmobility.in');
  });

  after(async () => {
    if (app) {
      await app.close();
    }
  });

  it('rejects invalid credentials on /api/v1/auth/login', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'driver1@safewheels.in', password: 'wrong' })
      .expect(401);
  });

  it('enforces strict driver isolation on assigned routes and students', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/routes/${morningRouteA}`)
      .set('Authorization', `Bearer ${driver2Token}`)
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/trips/start')
      .set('Authorization', `Bearer ${driver2Token}`)
      .send({ routeId: morningRouteA })
      .expect(403);

    const dash = await request(app.getHttpServer())
      .get('/api/v1/driver/dashboard')
      .set('Authorization', `Bearer ${driver1Token}`)
      .expect(200);
    assert.equal(dash.body.morningRoute.id, morningRouteA);
  });

  it('enforces guardian authorization on /api/v1/students/:id', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/students/${studentAarav}`)
      .set('Authorization', `Bearer ${parent2Token}`)
      .expect(403);

    const own = await request(app.getHttpServer())
      .get(`/api/v1/students/${studentAarav}`)
      .set('Authorization', `Bearer ${parent1Token}`)
      .expect(200);
    assert.equal(own.body.student.full_name, 'Aarav Desai');
  });

  it('executes Morning Workflow with geofencing and privacy-gated parent tracking', async () => {
    const startRes = await request(app.getHttpServer())
      .post('/api/v1/trips/start')
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({ routeId: morningRouteA, latitude: 23.041, longitude: 72.507 })
      .expect(201);
    activeMorningTripId = startRes.body.trip.id;
    assert.equal(startRes.body.students.length, 4);

    // BEFORE pickup: Parent 1 CANNOT view live vehicle coordinates
    const beforePickup = await request(app.getHttpServer())
      .get(`/api/v1/tracking/${activeMorningTripId}`)
      .set('Authorization', `Bearer ${parent1Token}`)
      .expect(200);
    assert.equal(beforePickup.body.trackingActive, false);
    assert.equal(beforePickup.body.vehicleLocation, null);

    // Driver enters Bodakdev Cross Road Gate (within 75m geofence) -> auto-match!
    const locRes = await request(app.getHttpServer())
      .post('/api/v1/tracking/location')
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({
        tripId: activeMorningTripId,
        latitude: 23.03985,
        longitude: 72.51265,
        speedKmh: 18,
        accuracyM: 8,
      })
      .expect(201);
    assert.ok(locRes.body.geofenceMatches.length >= 2);
    assert.ok(
      locRes.body.geofenceMatches.some((m: any) => m.studentId === studentAarav),
    );

    // Driver confirms Aarav PICKED_UP and Diya SELF
    const pickupRes = await request(app.getHttpServer())
      .post(`/api/v1/trips/${activeMorningTripId}/events`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({
        studentId: studentAarav,
        eventType: 'PICKED_UP',
        confirmationSource: 'GEOFENCE_AUTO',
        latitude: 23.03985,
        longitude: 72.51265,
      })
      .expect(201);
    aaravPickupEventId = pickupRes.body.event.id;
    assert.equal(pickupRes.body.parentTrackingActive, true);

    await request(app.getHttpServer())
      .post(`/api/v1/trips/${activeMorningTripId}/events`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({
        studentId: studentDiya,
        eventType: 'SELF',
        confirmationSource: 'GEOFENCE_AUTO',
      })
      .expect(201);

    // AFTER Aarav pickup: Parent 1 CAN track live; Parent 2 (Kabir SCHEDULED) CANNOT
    const p1During = await request(app.getHttpServer())
      .get(`/api/v1/tracking/${activeMorningTripId}`)
      .set('Authorization', `Bearer ${parent1Token}`)
      .expect(200);
    assert.equal(p1During.body.trackingActive, true);
    assert.ok(Math.abs(p1During.body.vehicleLocation.latitude - 23.03985) < 0.0001);

    const p2Before = await request(app.getHttpServer())
      .get(`/api/v1/tracking/${activeMorningTripId}`)
      .set('Authorization', `Bearer ${parent2Token}`)
      .expect(200);
    assert.equal(p2Before.body.trackingActive, false);
    assert.equal(p2Before.body.vehicleLocation, null);

    // Kabir NOT_COMING, Meera PICKED_UP
    await request(app.getHttpServer())
      .post(`/api/v1/trips/${activeMorningTripId}/events`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({ studentId: studentKabir, eventType: 'NOT_COMING', confirmationSource: 'MANUAL' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/trips/${activeMorningTripId}/events`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({ studentId: studentMeera, eventType: 'PICKED_UP', confirmationSource: 'MANUAL' })
      .expect(201);

    // Ending trip while onboard students remain unresolved returns 409 UNRESOLVED_STUDENTS
    const conflictEnd = await request(app.getHttpServer())
      .post(`/api/v1/trips/${activeMorningTripId}/end`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({})
      .expect(409);
    assert.equal(conflictEnd.body.code, 'UNRESOLVED_STUDENTS');

    // Drop Aarav at school -> Parent 1 live tracking ends immediately while Meera remains onboard
    await request(app.getHttpServer())
      .post(`/api/v1/trips/${activeMorningTripId}/events`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({
        studentId: studentAarav,
        eventType: 'DROPPED_AT_SCHOOL',
        confirmationSource: 'MANUAL',
        latitude: 23.0365,
        longitude: 72.545,
      })
      .expect(201);

    const p1AfterDrop = await request(app.getHttpServer())
      .get(`/api/v1/tracking/${activeMorningTripId}`)
      .set('Authorization', `Bearer ${parent1Token}`)
      .expect(200);
    assert.equal(p1AfterDrop.body.trackingActive, false);
    assert.equal(p1AfterDrop.body.vehicleLocation, null);

    const schoolView = await request(app.getHttpServer())
      .get(`/api/v1/tracking/${activeMorningTripId}`)
      .set('Authorization', `Bearer ${schoolToken}`)
      .expect(200);
    assert.equal(schoolView.body.trackingActive, true);

    await request(app.getHttpServer())
      .post(`/api/v1/trips/${activeMorningTripId}/events`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({ studentId: studentMeera, eventType: 'DROPPED_AT_SCHOOL', confirmationSource: 'MANUAL' })
      .expect(201);

    const completed = await request(app.getHttpServer())
      .post(`/api/v1/trips/${activeMorningTripId}/end`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({})
      .expect(201);
    assert.equal(completed.body.trip.status, 'COMPLETED');
  });

  it('enforces immutable student_events ledger and authorized corrections', async () => {
    await assert.rejects(
      db.query(`UPDATE student_events SET event_type = 'NOT_COMING' WHERE id = $1`, [
        aaravPickupEventId,
      ]),
      /immutable/i,
    );

    const corr = await request(app.getHttpServer())
      .post(`/api/v1/trips/${activeMorningTripId}/events`)
      .set('Authorization', `Bearer ${schoolToken}`)
      .send({
        studentId: studentAarav,
        eventType: 'CORRECTION',
        supersedesEventId: aaravPickupEventId,
        correctedStatus: 'DROPPED_AT_SCHOOL',
        notes: 'Verified arrival timestamp with gate CCTV',
      })
      .expect(201);
    assert.equal(corr.body.event.supersedes_event_id, aaravPickupEventId);
    assert.ok(corr.body.event.authorized_by_user_id);
  });

  it('runs independent Afternoon Workflow and School, Vendor, and SuperAdmin dashboards', async () => {
    const startAfternoon = await request(app.getHttpServer())
      .post('/api/v1/trips/start')
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({ routeId: afternoonRouteA, latitude: 23.0365, longitude: 72.545 })
      .expect(201);
    const afternoonTripId = startAfternoon.body.trip.id;

    await request(app.getHttpServer())
      .post(`/api/v1/trips/${afternoonTripId}/events`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({ studentId: studentAarav, eventType: 'PICKED_FROM_SCHOOL', confirmationSource: 'MANUAL' })
      .expect(201);

    const p1Live = await request(app.getHttpServer())
      .get(`/api/v1/tracking/${afternoonTripId}`)
      .set('Authorization', `Bearer ${parent1Token}`)
      .expect(200);
    assert.equal(p1Live.body.trackingActive, true);

    await request(app.getHttpServer())
      .post(`/api/v1/trips/${afternoonTripId}/events`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({ studentId: studentAarav, eventType: 'DROPPED_AT_HOME', confirmationSource: 'MANUAL' })
      .expect(201);

    const endWithEx = await request(app.getHttpServer())
      .post(`/api/v1/trips/${afternoonTripId}/end`)
      .set('Authorization', `Bearer ${driver1Token}`)
      .send({ forceException: true, reason: 'Students stayed for sports practice' })
      .expect(201);
    assert.equal(endWithEx.body.trip.status, 'EXCEPTION');

    const schoolDash = await request(app.getHttpServer())
      .get('/api/v1/school/dashboard')
      .set('Authorization', `Bearer ${schoolToken}`)
      .expect(200);
    assert.ok(schoolDash.body.overview.totalTransportStudents >= 5);

    const vendorFleet = await request(app.getHttpServer())
      .get('/api/v1/vendor/fleet')
      .set('Authorization', `Bearer ${vendorToken}`)
      .expect(200);
    assert.ok(vendorFleet.body.vehicles.length >= 2);
    assert.ok(vendorFleet.body.routes.length >= 4);

    const reportRes = await request(app.getHttpServer())
      .get('/api/v1/school/reports?type=route_performance')
      .set('Authorization', `Bearer ${schoolToken}`)
      .expect(200);
    assert.ok(reportRes.body.rows.length >= 2);

    const superRes = await request(app.getHttpServer())
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    assert.ok(superRes.body.schools.length >= 1);
  });
});
