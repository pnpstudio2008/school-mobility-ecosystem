package com.schoolmobility.core.network

import com.google.gson.Gson
import com.google.gson.JsonObject
import com.schoolmobility.core.model.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.ResponseBody.Companion.toResponseBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.POST

interface SupabaseRpcService {
    @POST("rest/v1/rpc/rpc_login")
    suspend fun login(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<LoginResponse>

    @POST("rest/v1/rpc/rpc_driver_dashboard")
    suspend fun getDriverDashboard(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<DriverDashboardResponse>

    @POST("rest/v1/rpc/rpc_start_trip")
    suspend fun startTrip(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<TripHydrationResponse>

    @POST("rest/v1/rpc/rpc_get_trip")
    suspend fun getTrip(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<TripHydrationResponse>

    @POST("rest/v1/rpc/rpc_record_student_event")
    suspend fun recordStudentEvent(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<RecordEventResponse>

    @POST("rest/v1/rpc/rpc_record_batch_events")
    suspend fun recordBatchEvents(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<Map<String, Any>>

    @POST("rest/v1/rpc/rpc_end_trip")
    suspend fun endTrip(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<JsonObject>

    @POST("rest/v1/rpc/rpc_send_location")
    suspend fun sendLocation(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<LocationPingResponse>

    @POST("rest/v1/rpc/rpc_report_emergency")
    suspend fun reportEmergency(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<EmergencyLogItem>

    @POST("rest/v1/rpc/rpc_parent_children")
    suspend fun getParentChildren(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<ParentChildrenResponse>

    @POST("rest/v1/rpc/rpc_parent_history")
    suspend fun getParentHistory(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<List<JourneyHistoryItem>>

    @POST("rest/v1/rpc/rpc_get_trip_tracking")
    suspend fun getTripTracking(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<TrackingStatusResponse>

    @POST("rest/v1/rpc/rpc_get_notifications")
    suspend fun getNotifications(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<List<NotificationItem>>

    @POST("rest/v1/rpc/rpc_mark_notification_read")
    suspend fun markNotificationRead(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<NotificationItem>

    @POST("rest/v1/rpc/rpc_vendor_overview")
    suspend fun getVendorOverview(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<VendorOverviewResponse>

    @POST("rest/v1/rpc/rpc_vendor_add_driver")
    suspend fun addVendorDriver(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<VendorOverviewResponse>

    @POST("rest/v1/rpc/rpc_vendor_assign_driver_vehicle")
    suspend fun assignVendorDriverVehicle(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<VendorOverviewResponse>

    @POST("rest/v1/rpc/rpc_school_overview")
    suspend fun getSchoolOverview(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<SchoolOverviewResponse>

    @POST("rest/v1/rpc/rpc_resolve_emergency")
    suspend fun resolveEmergency(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<EmergencyLogItem>

    @POST("rest/v1/rpc/rpc_super_admin_overview")
    suspend fun getSuperAdminOverview(@Body body: Map<String, @JvmSuppressWildcards Any?>): Response<SuperAdminOverviewResponse>
}

class SupabaseApiAdapter(
    private val session: SessionManager,
    private val rpc: SupabaseRpcService,
) : ApiService {
    private val gson = Gson()

    private fun requireToken(): String = session.token ?: ""

    override suspend fun login(request: LoginRequest): Response<LoginResponse> {
        return rpc.login(
            mapOf(
                "p_identifier" to request.identifier,
                "p_password" to request.password,
            ),
        )
    }

    override suspend fun me(): Response<UserProfile> {
        val user = session.getUser()
        return if (user != null) {
            Response.success(user)
        } else {
            Response.error(
                401,
                """{"message":"Not signed in"}""".toResponseBody("application/json".toMediaType()),
            )
        }
    }

    override suspend fun getDriverDashboard(): Response<DriverDashboardResponse> {
        return rpc.getDriverDashboard(mapOf("p_token" to requireToken()))
    }

    override suspend fun startTrip(request: StartTripRequest): Response<TripHydrationResponse> {
        return rpc.startTrip(
            mapOf(
                "p_token" to requireToken(),
                "p_route_id" to request.routeId,
                "p_latitude" to request.latitude,
                "p_longitude" to request.longitude,
                "p_accuracy_m" to (request.accuracyM ?: 10.0),
            ),
        )
    }

    override suspend fun getTrip(tripId: String): Response<TripHydrationResponse> {
        return rpc.getTrip(
            mapOf(
                "p_token" to requireToken(),
                "p_trip_id" to tripId,
            ),
        )
    }

    override suspend fun recordStudentEvent(
        tripId: String,
        request: RecordEventRequest,
    ): Response<RecordEventResponse> {
        return rpc.recordStudentEvent(
            mapOf(
                "p_token" to requireToken(),
                "p_trip_id" to tripId,
                "p_student_id" to request.studentId,
                "p_event_type" to request.eventType,
                "p_latitude" to request.latitude,
                "p_longitude" to request.longitude,
                "p_confirmation_source" to request.confirmationSource,
                "p_sync_status" to request.syncStatus,
                "p_event_timestamp" to request.eventTimestamp,
                "p_notes" to request.notes,
            ),
        )
    }

    override suspend fun recordBatchEvents(
        tripId: String,
        request: RecordBatchEventsRequest,
    ): Response<Map<String, Any>> {
        return rpc.recordBatchEvents(
            mapOf(
                "p_token" to requireToken(),
                "p_trip_id" to tripId,
                "p_events" to request.events,
            ),
        )
    }

    override suspend fun endTrip(
        tripId: String,
        request: EndTripRequest,
    ): Response<TripHydrationResponse> {
        val res = rpc.endTrip(
            mapOf(
                "p_token" to requireToken(),
                "p_trip_id" to tripId,
                "p_force_exception" to request.forceException,
                "p_reason" to request.reason,
                "p_latitude" to request.latitude,
                "p_longitude" to request.longitude,
            ),
        )
        if (!res.isSuccessful) {
            return Response.error(
                res.code(),
                res.errorBody() ?: """{"message":"HTTP ${res.code()}"}""".toResponseBody("application/json".toMediaType()),
            )
        }
        val body = res.body()
        if (body == null) {
            return Response.error(500, """{"message":"Empty response"}""".toResponseBody("application/json".toMediaType()))
        }
        // Supabase RPC returns HTTP 200 with conflict=true instead of HTTP 409
        if (body.has("conflict") && body.get("conflict").asBoolean) {
            return Response.error(
                409,
                body.toString().toResponseBody("application/json".toMediaType()),
            )
        }
        val parsed = gson.fromJson(body, TripHydrationResponse::class.java)
        return Response.success(parsed)
    }

    override suspend fun sendLocation(request: LocationPingRequest): Response<LocationPingResponse> {
        return rpc.sendLocation(
            mapOf(
                "p_token" to requireToken(),
                "p_trip_id" to request.tripId,
                "p_latitude" to request.latitude,
                "p_longitude" to request.longitude,
                "p_speed_kmh" to request.speedKmh,
                "p_heading" to request.heading,
                "p_accuracy_m" to request.accuracyM,
                "p_recorded_at" to request.recordedAt,
            ),
        )
    }

    override suspend fun reportEmergency(request: EmergencyRequest): Response<EmergencyLogItem> {
        return rpc.reportEmergency(
            mapOf(
                "p_token" to requireToken(),
                "p_emergency_type" to request.emergencyType,
                "p_description" to request.description,
                "p_trip_id" to request.tripId,
                "p_student_id" to request.studentId,
                "p_severity" to request.severity,
                "p_latitude" to request.latitude,
                "p_longitude" to request.longitude,
            ),
        )
    }

    override suspend fun getParentChildren(): Response<ParentChildrenResponse> {
        return rpc.getParentChildren(mapOf("p_token" to requireToken()))
    }

    override suspend fun getParentHistory(): Response<List<JourneyHistoryItem>> {
        return rpc.getParentHistory(mapOf("p_token" to requireToken()))
    }

    override suspend fun getTripTracking(
        tripId: String,
        studentId: String?,
    ): Response<TrackingStatusResponse> {
        return rpc.getTripTracking(
            mapOf(
                "p_token" to requireToken(),
                "p_trip_id" to tripId,
                "p_student_id" to studentId,
            ),
        )
    }

    override suspend fun getNotifications(): Response<List<NotificationItem>> {
        return rpc.getNotifications(mapOf("p_token" to requireToken()))
    }

    override suspend fun markNotificationRead(id: String): Response<NotificationItem> {
        return rpc.markNotificationRead(
            mapOf(
                "p_token" to requireToken(),
                "p_notification_id" to id,
            ),
        )
    }

    override suspend fun getVendorOverview(): Response<VendorOverviewResponse> {
        return rpc.getVendorOverview(mapOf("p_token" to requireToken()))
    }

    override suspend fun addVendorDriver(request: AddVendorDriverRequest): Response<VendorOverviewResponse> {
        return rpc.addVendorDriver(
            mapOf(
                "p_token" to requireToken(),
                "p_full_name" to request.fullName,
                "p_email" to request.email,
                "p_phone" to request.phone,
                "p_password" to request.password,
                "p_license_number" to request.licenseNumber,
                "p_assigned_vehicle_id" to request.assignedVehicleId,
            ),
        )
    }

    override suspend fun assignVendorDriverVehicle(request: AssignDriverVehicleRequest): Response<VendorOverviewResponse> {
        return rpc.assignVendorDriverVehicle(
            mapOf(
                "p_token" to requireToken(),
                "p_driver_id" to request.driverId,
                "p_vehicle_id" to request.vehicleId,
            ),
        )
    }

    override suspend fun getSchoolOverview(): Response<SchoolOverviewResponse> {
        return rpc.getSchoolOverview(mapOf("p_token" to requireToken()))
    }

    override suspend fun resolveEmergency(
        id: String,
        request: ResolveEmergencyRequest,
    ): Response<EmergencyLogItem> {
        return rpc.resolveEmergency(
            mapOf(
                "p_token" to requireToken(),
                "p_emergency_id" to id,
                "p_notes" to request.notes,
            ),
        )
    }

    override suspend fun getSuperAdminOverview(): Response<SuperAdminOverviewResponse> {
        return rpc.getSuperAdminOverview(mapOf("p_token" to requireToken()))
    }
}
