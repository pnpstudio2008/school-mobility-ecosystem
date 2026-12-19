package com.schoolmobility.core.model

import com.google.gson.annotations.SerializedName

data class LoginRequest(
    val identifier: String,
    val password: String,
)

data class LoginResponse(
    val accessToken: String,
    val tokenType: String,
    val user: UserProfile,
)

data class UserProfile(
    val userId: String,
    val email: String,
    val phone: String,
    val fullName: String,
    val role: String,
    val schoolId: String?,
    val schoolName: String?,
    val vendorId: String?,
    val vendorName: String?,
    val driverId: String?,
    val guardianId: String?,
)

// Driver Models
data class DriverDashboardResponse(
    val driver: DriverProfile,
    val morningRoute: RouteSummary?,
    val afternoonRoute: RouteSummary?,
    val routes: List<RouteSummary>,
    val activeTrip: TodayTripBrief?,
)

data class DriverProfile(
    val id: String,
    @SerializedName("full_name") val fullName: String,
    @SerializedName("mobile_number") val mobileNumber: String,
    @SerializedName("license_number") val licenseNumber: String,
    @SerializedName("license_validity") val licenseValidity: String?,
    @SerializedName("employment_status") val employmentStatus: String,
    @SerializedName("school_name") val schoolName: String,
    @SerializedName("school_lat") val schoolLat: Double,
    @SerializedName("school_lng") val schoolLng: Double,
    @SerializedName("vehicle_id") val vehicleId: String?,
    @SerializedName("registration_number") val registrationNumber: String?,
    @SerializedName("vehicle_category") val vehicleCategory: String?,
    @SerializedName("vehicle_model") val vehicleModel: String?,
    @SerializedName("seating_capacity") val seatingCapacity: Int?,
    @SerializedName("ownership_type") val ownershipType: String?,
    @SerializedName("availability_status") val availabilityStatus: String?,
)

data class TodayTripBrief(
    val id: String,
    @SerializedName("route_id") val routeId: String?,
    val direction: String?,
    val status: String,
    @SerializedName("started_at") val startedAt: String?,
    @SerializedName("ended_at") val endedAt: String?,
)

data class RouteSummary(
    val id: String,
    val name: String,
    val direction: String,
    @SerializedName("starting_point") val startingPoint: String,
    val destination: String,
    @SerializedName("start_lat") val startLat: Double,
    @SerializedName("start_lng") val startLng: Double,
    @SerializedName("dest_lat") val destLat: Double,
    @SerializedName("dest_lng") val destLng: Double,
    @SerializedName("scheduled_start_time") val scheduledStartTime: String,
    @SerializedName("assigned_student_count") val assignedStudentCount: Int?,
    @SerializedName("today_trip") val todayTrip: TodayTripBrief?,
)

data class RouteStop(
    val id: String,
    @SerializedName("student_id") val studentId: String?,
    @SerializedName("stop_name") val stopName: String,
    @SerializedName("stop_order") val stopOrder: Int,
    val latitude: Double,
    val longitude: Double,
    @SerializedName("geofence_radius_m") val geofenceRadiusM: Int,
    @SerializedName("expected_arrival_time") val expectedArrivalTime: String,
    @SerializedName("student_name") val studentName: String?,
)

data class StartTripRequest(
    val routeId: String,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val accuracyM: Double? = null,
)

data class TripHydrationResponse(
    val trip: TripInfo,
    val stops: List<RouteStop>,
    val students: List<TripStudent>,
)

data class TripInfo(
    val id: String,
    @SerializedName("route_id") val routeId: String,
    @SerializedName("route_name") val routeName: String,
    val direction: String,
    val status: String,
    @SerializedName("starting_point") val startingPoint: String,
    val destination: String,
    @SerializedName("start_lat") val startLat: Double,
    @SerializedName("start_lng") val startLng: Double,
    @SerializedName("dest_lat") val destLat: Double,
    @SerializedName("dest_lng") val destLng: Double,
    @SerializedName("registration_number") val registrationNumber: String,
    @SerializedName("vehicle_category") val vehicleCategory: String?,
    @SerializedName("driver_name") val driverName: String,
    @SerializedName("school_name") val schoolName: String,
    @SerializedName("school_lat") val schoolLat: Double,
    @SerializedName("school_lng") val schoolLng: Double,
    @SerializedName("current_lat") val currentLat: Double?,
    @SerializedName("current_lng") val currentLng: Double?,
    @SerializedName("route_deviation_detected") val routeDeviationDetected: Boolean?,
)

data class TripStudent(
    val id: String,
    @SerializedName("student_id") val studentId: String,
    @SerializedName("stop_id") val stopId: String?,
    @SerializedName("current_status") val currentStatus: String,
    @SerializedName("parent_tracking_active") val parentTrackingActive: Boolean,
    @SerializedName("pickup_at") val pickupAt: String?,
    @SerializedName("drop_at") val dropAt: String?,
    @SerializedName("full_name") val fullName: String,
    @SerializedName("admission_number") val admissionNumber: String,
    @SerializedName("class_name") val className: String,
    @SerializedName("section") val section: String,
    @SerializedName("pickup_address") val pickupAddress: String,
    @SerializedName("drop_address") val dropAddress: String,
    @SerializedName("stop_name") val stopName: String?,
    @SerializedName("stop_order") val stopOrder: Int?,
    @SerializedName("stop_lat") val stopLat: Double?,
    @SerializedName("stop_lng") val stopLng: Double?,
    @SerializedName("geofence_radius_m") val geofenceRadiusM: Int?,
    @SerializedName("expected_arrival_time") val expectedArrivalTime: String?,
    @SerializedName("guardian_summary") val guardianSummary: String?,
)

data class RecordEventRequest(
    val studentId: String,
    val eventType: String,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val confirmationSource: String = "MANUAL",
    val syncStatus: String = "SYNCED",
    val eventTimestamp: String? = null,
    val notes: String? = null,
)

data class RecordBatchEventsRequest(
    val events: List<RecordEventRequest>,
)

data class RecordEventResponse(
    val currentStatus: String,
    val parentTrackingActive: Boolean,
)

data class EndTripRequest(
    val forceException: Boolean = false,
    val reason: String? = null,
    val latitude: Double? = null,
    val longitude: Double? = null,
)

data class LocationPingRequest(
    val tripId: String,
    val latitude: Double,
    val longitude: Double,
    val speedKmh: Double = 24.0,
    val heading: Double = 0.0,
    val accuracyM: Double = 10.0,
    val recordedAt: String? = null,
)

data class GeofenceMatch(
    val studentId: String,
    val studentName: String,
    val className: String,
    val section: String,
    val stopId: String,
    val stopName: String,
    val address: String?,
    val distanceMeters: Int,
    val geofenceRadiusM: Int,
    val expectedAction: String,
)

data class NextStopEta(
    val stopId: String?,
    val stopName: String?,
    val studentName: String?,
    val distanceMeters: Int,
    val etaMinutes: Int,
)

data class LocationPingResponse(
    val tripId: String,
    val latitude: Double,
    val longitude: Double,
    val speedKmh: Double,
    val accuracyM: Double,
    val isStale: Boolean,
    val lowAccuracyWarning: Boolean,
    val routeDeviation: Boolean,
    val etaToDestinationMin: Int,
    val nextStop: NextStopEta?,
    val lastLocationAt: String,
    val geofenceMatches: List<GeofenceMatch> = emptyList(),
)

// Parent Models
data class ParentChildrenResponse(
    val guardian: GuardianProfile,
    val children: List<ParentChildItem>,
)

data class GuardianProfile(
    val id: String,
    @SerializedName("full_name") val fullName: String,
    val phone: String,
    val email: String,
    val relationship: String,
    @SerializedName("emergency_contact") val emergencyContact: String,
    val address: String,
    @SerializedName("school_name") val schoolName: String,
    @SerializedName("school_address") val schoolAddress: String?,
    @SerializedName("school_phone") val schoolPhone: String?,
)

data class ParentTripSnapshot(
    @SerializedName("trip_id") val tripId: String,
    val direction: String,
    @SerializedName("trip_status") val tripStatus: String,
    @SerializedName("current_status") val currentStatus: String,
    @SerializedName("parent_tracking_active") val parentTrackingActive: Boolean,
    @SerializedName("pickup_at") val pickupAt: String?,
    @SerializedName("drop_at") val dropAt: String?,
    @SerializedName("last_location_at") val lastLocationAt: String?,
)

data class ParentChildItem(
    val id: String,
    @SerializedName("admission_number") val admissionNumber: String,
    @SerializedName("full_name") val fullName: String,
    @SerializedName("class_name") val className: String,
    val section: String,
    @SerializedName("school_name") val schoolName: String,
    @SerializedName("school_lat") val schoolLat: Double,
    @SerializedName("school_lng") val schoolLng: Double,
    @SerializedName("pickup_address") val pickupAddress: String,
    @SerializedName("drop_address") val dropAddress: String,
    @SerializedName("morning_route_name") val morningRouteName: String?,
    @SerializedName("morning_vehicle_reg") val morningVehicleReg: String?,
    @SerializedName("morning_vehicle_model") val morningVehicleModel: String?,
    @SerializedName("morning_driver_name") val morningDriverName: String?,
    @SerializedName("morning_driver_phone") val morningDriverPhone: String?,
    @SerializedName("morning_stop_name") val morningStopName: String?,
    @SerializedName("morning_expected_time") val morningExpectedTime: String?,
    @SerializedName("afternoon_route_name") val afternoonRouteName: String?,
    @SerializedName("afternoon_vehicle_reg") val afternoonVehicleReg: String?,
    @SerializedName("afternoon_vehicle_model") val afternoonVehicleModel: String?,
    @SerializedName("afternoon_driver_name") val afternoonDriverName: String?,
    @SerializedName("afternoon_driver_phone") val afternoonDriverPhone: String?,
    @SerializedName("afternoon_stop_name") val afternoonStopName: String?,
    @SerializedName("afternoon_expected_time") val afternoonExpectedTime: String?,
    val morningTrip: ParentTripSnapshot?,
    val afternoonTrip: ParentTripSnapshot?,
    val activeTrackingTripId: String?,
)

data class TrackingVehicleBrief(
    val registrationNumber: String,
    val category: String?,
    val model: String?,
)

data class TrackingDriverBrief(
    val fullName: String,
    val mobileNumber: String?,
)

data class TrackingVehicleLocation(
    val latitude: Double,
    val longitude: Double,
    val speedKmh: Double?,
    val heading: Double?,
    val accuracyM: Double?,
    val routeDeviation: Boolean?,
)

data class TrackingRouteInfo(
    val startingPoint: String,
    val destination: String,
    val startLat: Double,
    val startLng: Double,
    val destLat: Double,
    val destLng: Double,
)

data class TrackingStatusResponse(
    val tripId: String,
    val routeName: String,
    val direction: String,
    val status: String,
    val trackingActive: Boolean,
    val message: String?,
    val vehicle: TrackingVehicleBrief?,
    val driver: TrackingDriverBrief?,
    val route: TrackingRouteInfo?,
    val vehicleLocation: TrackingVehicleLocation?,
    val etaMinutes: Int?,
    val lastLocationAt: String?,
)

data class JourneyHistoryItem(
    @SerializedName("journey_date") val journeyDate: String,
    @SerializedName("student_id") val studentId: String,
    @SerializedName("student_name") val studentName: String,
    @SerializedName("class_name") val className: String,
    val section: String,
    @SerializedName("morning_status") val morningStatus: String?,
    @SerializedName("morning_pickup_time") val morningPickupTime: String?,
    @SerializedName("school_arrival_time") val schoolArrivalTime: String?,
    @SerializedName("afternoon_status") val afternoonStatus: String?,
    @SerializedName("afternoon_pickup_time") val afternoonPickupTime: String?,
    @SerializedName("home_drop_time") val homeDropTime: String?,
)

data class NotificationItem(
    val id: String,
    @SerializedName("student_id") val studentId: String?,
    @SerializedName("student_name") val studentName: String?,
    @SerializedName("trip_id") val tripId: String?,
    @SerializedName("event_type") val eventType: String,
    val title: String,
    val message: String,
    @SerializedName("read_at") val readAt: String?,
    @SerializedName("created_at") val createdAt: String,
)

data class EmergencyRequest(
    val tripId: String? = null,
    val studentId: String? = null,
    val emergencyType: String,
    val severity: String = "HIGH",
    val description: String,
    val latitude: Double? = null,
    val longitude: Double? = null,
)

data class EmergencyLogItem(
    val id: String,
    @SerializedName("emergency_type") val emergencyType: String,
    val severity: String,
    val description: String,
    val status: String,
    @SerializedName("created_at") val createdAt: String,
)
