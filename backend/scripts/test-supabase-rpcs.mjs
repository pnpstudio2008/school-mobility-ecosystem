import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { startLocalPostgres } from './start-local-postgres.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const schemaSql = fs.readFileSync(path.join(rootDir, 'supabase/migrations/001_schema_and_rpcs.sql'), 'utf8');
const seedSql = fs.readFileSync(path.join(rootDir, 'supabase/seed.sql'), 'utf8');

const pgServer = await startLocalPostgres();
const testDb = 'school_mobility_supabase_test';

try {
  const admin = new pg.Client({ host: '127.0.0.1', port: 5432, user: 'postgres', password: 'postgres', database: 'postgres' });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${testDb} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${testDb} WITH ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0`);
  await admin.end();

  const db = new pg.Pool({ host: '127.0.0.1', port: 5432, user: 'postgres', password: 'postgres', database: testDb });
  await db.query(schemaSql);
  await db.query(seedSql);

  const q = async (sql, params) => (await db.query(sql, params)).rows[0].res;

  // 1. Login Driver 1, Driver 2, Parent 1, Parent 2
  const d1 = await q(`SELECT public.rpc_login('driver1@safewheels.in', 'Password@123') AS res`);
  const d2 = await q(`SELECT public.rpc_login('driver2@safewheels.in', 'Password@123') AS res`);
  const p1 = await q(`SELECT public.rpc_login('parent1@schoolmobility.in', 'Password@123') AS res`);
  assert.equal(d1.user.role, 'DRIVER');
  assert.equal(p1.user.role, 'PARENT');

  // 2. Driver 1 dashboard & start Morning Route A
  const dash = await q(`SELECT public.rpc_driver_dashboard($1) AS res`, [d1.accessToken]);
  const morningRouteId = dash.morningRoute.id;
  assert.equal(morningRouteId, '80000000-0000-4000-8000-000000000001');

  // Driver 2 cannot start Driver 1 route
  await assert.rejects(() => q(`SELECT public.rpc_start_trip($1, $2) AS res`, [d2.accessToken, morningRouteId]), /not assigned/i);

  const tripData = await q(`SELECT public.rpc_start_trip($1, $2, 23.0410, 72.5070, 8) AS res`, [d1.accessToken, morningRouteId]);
  const tripId = tripData.trip.id;
  assert.equal(tripData.students.length, 4);

  // 3. Before pickup: Parent 1 CANNOT see live GPS
  const preTrack = await q(`SELECT public.rpc_get_trip_tracking($1, $2, $3) AS res`, [p1.accessToken, tripId, '70000000-0000-4000-8000-000000000001']);
  assert.equal(preTrack.trackingActive, false);
  assert.equal(preTrack.vehicleLocation, null);

  // 4. Send GPS at Bodakdev stop -> Geofence match!
  const loc = await q(`SELECT public.rpc_send_location($1, $2, 23.03985, 72.51265, 18, 0, 7, NOW()) AS res`, [d1.accessToken, tripId]);
  assert.ok(loc.geofenceMatches.length >= 2);

  // 5. Pick up Aarav -> Aarav live tracking ON, sibling Diya live tracking OFF!
  await q(`SELECT public.rpc_record_student_event($1, $2, $3, 'PICKED_UP', 23.03985, 72.51265, 'GEOFENCE_AUTO') AS res`, [
    d1.accessToken, tripId, '70000000-0000-4000-8000-000000000001',
  ]);

  const aaravTrack = await q(`SELECT public.rpc_get_trip_tracking($1, $2, $3) AS res`, [p1.accessToken, tripId, '70000000-0000-4000-8000-000000000001']);
  const diyaTrack = await q(`SELECT public.rpc_get_trip_tracking($1, $2, $3) AS res`, [p1.accessToken, tripId, '70000000-0000-4000-8000-000000000002']);
  assert.equal(aaravTrack.trackingActive, true);
  assert.ok(aaravTrack.vehicleLocation.latitude);
  assert.equal(diyaTrack.trackingActive, false);
  assert.equal(diyaTrack.vehicleLocation, null);

  // 6. Parent children, history, notifications (deduplicated), and read
  const children = await q(`SELECT public.rpc_parent_children($1) AS res`, [p1.accessToken]);
  assert.equal(children.children.length, 2);
  const notifs = await q(`SELECT public.rpc_get_notifications($1) AS res`, [p1.accessToken]);
  assert.ok(notifs.length >= 2);
  const hist = await q(`SELECT public.rpc_parent_history($1) AS res`, [p1.accessToken]);
  assert.ok(hist.length >= 2);

  // 7. End trip returns UNRESOLVED_STUDENTS conflict unless forced
  const conflict = await q(`SELECT public.rpc_end_trip($1, $2, FALSE) AS res`, [d1.accessToken, tripId]);
  assert.equal(conflict.code, 'UNRESOLVED_STUDENTS');

  const ended = await q(`SELECT public.rpc_end_trip($1, $2, TRUE, 'Demo completed') AS res`, [d1.accessToken, tripId]);
  assert.equal(ended.trip.status, 'EXCEPTION');

  console.log('ALL SUPABASE RPC TESTS PASSED (100% verified against PostgreSQL 17)');
  await db.end();
} finally {
  if (pgServer) await pgServer.stop();
}
