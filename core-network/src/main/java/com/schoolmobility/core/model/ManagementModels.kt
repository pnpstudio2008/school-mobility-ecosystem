package com.schoolmobility.core.model

import com.google.gson.annotations.SerializedName

// Shared Active Trip & Emergency Models for Vendor & School Admin
data class ManagedActiveTrip(
    val id: String,
    @SerializedName("route_name") val routeName: String,
    val direction: String,
    val status: String,
    @SerializedName("vendor_name") val vendorName: String? = null,
    @SerializedName("vehicle_reg") val vehicleReg: String? = null,
    @SerializedName("vehicle_category") val vehicleCategory: String? = null,
    @SerializedName("seating_capacity") val seatingCapacity: Int? = null,
    @SerializedName("driver_name") val driverName: String? = null,
    @SerializedName("driver_phone") val driverPhone: String? = null,
    @SerializedName("current_lat") val currentLat: Double? = null,
    @SerializedName("current_lng") val currentLng: Double? = null,
    @SerializedName("current_speed_kmh") val currentSpeedKmh: Double? = null,
    @SerializedName("last_location_at") val lastLocationAt: String? = null,
    @SerializedName("route_deviation_detected") val routeDeviationDetected: Boolean? = null,
    @SerializedName("total_students") val totalStudents: Int = 0,
    @SerializedName("onboard_count") val onboardCount: Int = 0,
    @SerializedName("dropped_count") val droppedCount: Int = 0,
    @SerializedName("waiting_count") val waitingCount: Int = 0,
)

data class ManagedEmergencyItem(
    val id: String,
    @SerializedName("emergency_type") val emergencyType: String,
    val severity: String,
    val description: String,
    val status: String,
    @SerializedName("created_at") val createdAt: String,
    @SerializedName("resolved_at") val resolvedAt: String? = null,
    @SerializedName("resolution_notes") val resolutionNotes: String? = null,
    @SerializedName("driver_name") val driverName: String? = null,
    @SerializedName("vehicle_reg") val vehicleReg: String? = null,
    @SerializedName("student_name") val studentName: String? = null,
    @SerializedName("route_name") val routeName: String? = null,
)

// Vendor Models
data class VendorInfo(
    val id: String,
    val name: String,
    val code: String,
    @SerializedName("contact_name") val contactName: String,
    @SerializedName("contact_email") val contactEmail: String,
    @SerializedName("contact_phone") val contactPhone: String,
    val address: String,
    @SerializedName("school_name") val schoolName: String,
    @SerializedName("school_city") val schoolCity: String,
)

data class VendorKpis(
    val totalVehicles: Int = 0,
    val totalDrivers: Int = 0,
    val totalStudents: Int = 0,
    val activeTrips: Int = 0,
    val studentsOnboardNow: Int = 0,
    val openEmergencies: Int = 0,
)

data class VendorVehicleItem(
    val id: String,
    @SerializedName("registration_number") val registrationNumber: String,
    val category: String,
    val model: String,
    @SerializedName("seating_capacity") val seatingCapacity: Int,
    @SerializedName("ownership_type") val ownershipType: String,
    @SerializedName("availability_status") val availabilityStatus: String,
    @SerializedName("driver_id") val driverId: String?,
    @SerializedName("driver_name") val driverName: String?,
    @SerializedName("driver_phone") val driverPhone: String?,
    @SerializedName("total_assigned_students") val totalAssignedStudents: Int = 0,
    @SerializedName("morning_assigned_count") val morningAssignedCount: Int = 0,
    @SerializedName("afternoon_assigned_count") val afternoonAssignedCount: Int = 0,
    @SerializedName("onboard_now_count") val onboardNowCount: Int = 0,
    @SerializedName("active_trip") val activeTrip: ManagedActiveTrip? = null,
)

data class VendorDriverItem(
    val id: String,
    @SerializedName("full_name") val fullName: String,
    @SerializedName("mobile_number") val mobileNumber: String,
    @SerializedName("license_number") val licenseNumber: String,
    @SerializedName("license_validity") val licenseValidity: String?,
    @SerializedName("employment_status") val employmentStatus: String,
    val email: String,
    @SerializedName("vehicle_id") val vehicleId: String?,
    @SerializedName("vehicle_reg") val vehicleReg: String?,
    @SerializedName("vehicle_category") val vehicleCategory: String?,
    @SerializedName("vehicle_model") val vehicleModel: String?,
    @SerializedName("seating_capacity") val seatingCapacity: Int?,
    @SerializedName("assigned_student_count") val assignedStudentCount: Int = 0,
    @SerializedName("carrying_now_count") val carryingNowCount: Int = 0,
    @SerializedName("route_count") val routeCount: Int = 0,
    @SerializedName("active_route_name") val activeRouteName: String? = null,
)

data class VendorRouteBrief(
    val id: String,
    val name: String,
    val direction: String,
    @SerializedName("starting_point") val startingPoint: String,
    val destination: String,
    @SerializedName("scheduled_start_time") val scheduledStartTime: String,
    @SerializedName("vehicle_reg") val vehicleReg: String?,
    @SerializedName("vehicle_category") val vehicleCategory: String?,
    @SerializedName("driver_name") val driverName: String?,
    @SerializedName("assigned_students") val assignedStudents: Int = 0,
)

data class VendorOverviewResponse(
    val vendor: VendorInfo,
    val kpis: VendorKpis,
    val vehicles: List<VendorVehicleItem>,
    val drivers: List<VendorDriverItem>,
    val activeTrips: List<ManagedActiveTrip>,
    val routes: List<VendorRouteBrief>,
    val emergencies: List<ManagedEmergencyItem>,
)

data class AddVendorDriverRequest(
    val fullName: String,
    val email: String,
    val phone: String,
    val password: String,
    val licenseNumber: String,
    val assignedVehicleId: String? = null,
)

data class AssignDriverVehicleRequest(
    val driverId: String,
    val vehicleId: String? = null,
)

data class ResolveEmergencyRequest(
    val notes: String = "Acknowledged and resolved",
)

// School Admin Models
data class SchoolInfo(
    val id: String,
    val name: String,
    val code: String,
    val address: String,
    val city: String,
    val state: String,
    @SerializedName("contact_email") val contactEmail: String,
    @SerializedName("contact_phone") val contactPhone: String,
    @SerializedName("subscription_tier") val subscriptionTier: String,
)

data class SchoolKpis(
    val totalStudents: Int = 0,
    val totalVendors: Int = 0,
    val totalVehicles: Int = 0,
    val totalDrivers: Int = 0,
    val activeTrips: Int = 0,
    val studentsOnboardNow: Int = 0,
    val studentsDroppedSafeToday: Int = 0,
    val openEmergencies: Int = 0,
)

data class SchoolVendorSummary(
    val id: String,
    val name: String,
    val code: String,
    @SerializedName("contact_name") val contactName: String,
    @SerializedName("contact_phone") val contactPhone: String,
    @SerializedName("vehicle_count") val vehicleCount: Int = 0,
    @SerializedName("driver_count") val driverCount: Int = 0,
    @SerializedName("student_count") val studentCount: Int = 0,
    @SerializedName("active_trip_count") val activeTripCount: Int = 0,
    val drivers: List<VendorDriverItem> = emptyList(),
    val vehicles: List<VendorVehicleItem> = emptyList(),
)

data class SchoolStudentStatusItem(
    val id: String,
    @SerializedName("admission_number") val admissionNumber: String,
    @SerializedName("full_name") val fullName: String,
    @SerializedName("class_name") val className: String,
    val section: String,
    @SerializedName("pickup_address") val pickupAddress: String,
    @SerializedName("transport_eligible") val transportEligible: Boolean,
    @SerializedName("vendor_name") val vendorName: String,
    @SerializedName("morning_route_name") val morningRouteName: String?,
    @SerializedName("morning_vehicle_reg") val morningVehicleReg: String?,
    @SerializedName("afternoon_route_name") val afternoonRouteName: String?,
    @SerializedName("afternoon_vehicle_reg") val afternoonVehicleReg: String?,
    @SerializedName("morning_status") val morningStatus: String?,
    @SerializedName("afternoon_status") val afternoonStatus: String?,
    @SerializedName("guardian_summary") val guardianSummary: String?,
)

data class SchoolOverviewResponse(
    val school: SchoolInfo,
    val kpis: SchoolKpis,
    val vendors: List<SchoolVendorSummary>,
    val activeTrips: List<ManagedActiveTrip>,
    val students: List<SchoolStudentStatusItem>,
    val emergencies: List<ManagedEmergencyItem>,
)

// Platform Super Admin Models
data class SuperAdminKpis(
    val totalSchools: Int = 0,
    val totalVendors: Int = 0,
    val totalVehicles: Int = 0,
    val totalDrivers: Int = 0,
    val totalStudents: Int = 0,
    val totalUsers: Int = 0,
    val activeTrips: Int = 0,
    val openEmergencies: Int = 0,
)

data class SuperAdminSchoolItem(
    val id: String,
    val name: String,
    val code: String,
    val city: String,
    val state: String,
    @SerializedName("contact_email") val contactEmail: String,
    @SerializedName("contact_phone") val contactPhone: String,
    @SerializedName("subscription_tier") val subscriptionTier: String,
    @SerializedName("vendor_count") val vendorCount: Int = 0,
    @SerializedName("vehicle_count") val vehicleCount: Int = 0,
    @SerializedName("driver_count") val driverCount: Int = 0,
    @SerializedName("student_count") val studentCount: Int = 0,
)

data class SuperAdminVendorItem(
    val id: String,
    val name: String,
    val code: String,
    @SerializedName("contact_name") val contactName: String,
    @SerializedName("contact_phone") val contactPhone: String,
    @SerializedName("school_name") val schoolName: String,
    @SerializedName("vehicle_count") val vehicleCount: Int = 0,
    @SerializedName("driver_count") val driverCount: Int = 0,
    @SerializedName("student_count") val studentCount: Int = 0,
)

data class SuperAdminAuditItem(
    val id: String,
    val action: String,
    @SerializedName("actor_role") val actorRole: String?,
    @SerializedName("actor_name") val actorName: String?,
    @SerializedName("entity_type") val entityType: String?,
    @SerializedName("created_at") val createdAt: String,
)

data class SuperAdminOverviewResponse(
    val kpis: SuperAdminKpis,
    val schools: List<SuperAdminSchoolItem>,
    val vendors: List<SuperAdminVendorItem>,
    val recentAuditLogs: List<SuperAdminAuditItem>,
)
