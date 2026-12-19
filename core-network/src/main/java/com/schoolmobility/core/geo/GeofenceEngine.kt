package com.schoolmobility.core.geo

import com.schoolmobility.core.model.GeofenceMatch
import com.schoolmobility.core.model.TripStudent
import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

object GeofenceEngine {
    private const val EARTH_RADIUS_METERS = 6371000.0

    fun haversineMeters(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val dLat = Math.toRadians(lat2 - lat1)
        val dLon = Math.toRadians(lon2 - lon1)
        val a = sin(dLat / 2.0).pow(2) +
            cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(dLon / 2.0).pow(2)
        return 2.0 * EARTH_RADIUS_METERS * asin(minOf(1.0, sqrt(a)))
    }

    fun detectLocalGeofenceMatches(
        currentLat: Double,
        currentLng: Double,
        direction: String,
        students: List<TripStudent>,
    ): List<GeofenceMatch> {
        val matches = mutableListOf<GeofenceMatch>()
        for (st in students) {
            val stopLat = st.stopLat ?: continue
            val stopLng = st.stopLng ?: continue
            val eligible = if (direction == "MORNING") {
                st.currentStatus == "SCHEDULED" || st.currentStatus == "PENDING"
            } else {
                st.currentStatus == "PICKED_FROM_SCHOOL"
            }
            if (!eligible) continue

            val dist = haversineMeters(currentLat, currentLng, stopLat, stopLng)
            val radius = st.geofenceRadiusM ?: 75
            if (dist <= radius) {
                matches.add(
                    GeofenceMatch(
                        studentId = st.studentId,
                        studentName = st.fullName,
                        className = st.className,
                        section = st.section,
                        stopId = st.stopId ?: "",
                        stopName = st.stopName ?: st.pickupAddress,
                        address = if (direction == "MORNING") st.pickupAddress else st.dropAddress,
                        distanceMeters = dist.toInt(),
                        geofenceRadiusM = radius,
                        expectedAction = if (direction == "MORNING") "PICKUP_CONFIRMATION" else "HOME_DROP_CONFIRMATION",
                    ),
                )
            }
        }
        return matches
    }
}
