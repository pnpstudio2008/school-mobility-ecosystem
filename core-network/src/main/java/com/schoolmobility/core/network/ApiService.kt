package com.schoolmobility.core.network

import com.schoolmobility.core.model.*
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path

interface ApiService {
    @POST("api/v1/auth/login")
    suspend fun login(@Body request: LoginRequest): Response<LoginResponse>

    @GET("api/v1/auth/me")
    suspend fun me(): Response<UserProfile>

    // Driver Endpoints
    @GET("api/v1/driver/dashboard")
    suspend fun getDriverDashboard(): Response<DriverDashboardResponse>

    @POST("api/v1/trips/start")
    suspend fun startTrip(@Body request: StartTripRequest): Response<TripHydrationResponse>

    @GET("api/v1/trips/{id}")
    suspend fun getTrip(@Path("id") tripId: String): Response<TripHydrationResponse>

    @POST("api/v1/trips/{id}/events")
    suspend fun recordStudentEvent(
        @Path("id") tripId: String,
        @Body request: RecordEventRequest,
    ): Response<RecordEventResponse>

    @POST("api/v1/trips/{id}/events/batch")
    suspend fun recordBatchEvents(
        @Path("id") tripId: String,
        @Body request: RecordBatchEventsRequest,
    ): Response<Map<String, Any>>

    @POST("api/v1/trips/{id}/end")
    suspend fun endTrip(
        @Path("id") tripId: String,
        @Body request: EndTripRequest,
    ): Response<TripHydrationResponse>

    @POST("api/v1/tracking/location")
    suspend fun sendLocation(@Body request: LocationPingRequest): Response<LocationPingResponse>

    @POST("api/v1/emergencies")
    suspend fun reportEmergency(@Body request: EmergencyRequest): Response<EmergencyLogItem>

    // Parent Endpoints
    @GET("api/v1/parent/children")
    suspend fun getParentChildren(): Response<ParentChildrenResponse>

    @GET("api/v1/parent/history")
    suspend fun getParentHistory(): Response<List<JourneyHistoryItem>>

    @GET("api/v1/tracking/{tripId}")
    suspend fun getTripTracking(
        @Path("tripId") tripId: String,
        @retrofit2.http.Query("studentId") studentId: String? = null,
    ): Response<TrackingStatusResponse>

    @GET("api/v1/notifications")
    suspend fun getNotifications(): Response<List<NotificationItem>>

    @POST("api/v1/notifications/{id}/read")
    suspend fun markNotificationRead(@Path("id") id: String): Response<NotificationItem>

    // Vendor Endpoints
    @GET("api/v1/vendor/overview")
    suspend fun getVendorOverview(): Response<VendorOverviewResponse>

    @POST("api/v1/vendor/drivers")
    suspend fun addVendorDriver(@Body request: AddVendorDriverRequest): Response<VendorOverviewResponse>

    @POST("api/v1/vendor/drivers/assign-vehicle")
    suspend fun assignVendorDriverVehicle(@Body request: AssignDriverVehicleRequest): Response<VendorOverviewResponse>

    // School Admin Endpoints
    @GET("api/v1/school/overview")
    suspend fun getSchoolOverview(): Response<SchoolOverviewResponse>

    @POST("api/v1/emergencies/{id}/resolve")
    suspend fun resolveEmergency(
        @Path("id") id: String,
        @Body request: ResolveEmergencyRequest,
    ): Response<EmergencyLogItem>

    // Platform Super Admin Endpoint
    @GET("api/v1/super-admin/overview")
    suspend fun getSuperAdminOverview(): Response<SuperAdminOverviewResponse>
}
