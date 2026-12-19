package com.schoolmobility.core.geo

import com.schoolmobility.core.model.TripStudent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class GeofenceEngineTest {

    @Test
    fun haversineMetersComputesAccurateStopDistance() {
        val meters = GeofenceEngine.haversineMeters(23.0398, 72.5126, 23.0402, 72.5126)
        assertTrue("Expected ~44m, got $meters", meters in 40.0..50.0)
    }

    @Test
    fun detectLocalGeofenceMatchesTriggersOnlyWithinRadiusAndPendingStatus() {
        val students = listOf(
            TripStudent(
                id = "ts1",
                studentId = "st1",
                stopId = "stop1",
                currentStatus = "SCHEDULED",
                parentTrackingActive = false,
                pickupAt = null,
                dropAt = null,
                fullName = "Aarav Desai",
                admissionNumber = "SPS-101",
                className = "Class 6",
                section = "A",
                pickupAddress = "Bodakdev Gate",
                dropAddress = "Bodakdev Gate",
                stopName = "Bodakdev Cross Road",
                stopOrder = 1,
                stopLat = 23.0398,
                stopLng = 72.5126,
                geofenceRadiusM = 75,
                expectedArrivalTime = "07:22",
                guardianSummary = "Ananya Desai",
            ),
            TripStudent(
                id = "ts2",
                studentId = "st2",
                stopId = "stop2",
                currentStatus = "PICKED_UP",
                parentTrackingActive = true,
                pickupAt = "2026-12-19T07:22:00Z",
                dropAt = null,
                fullName = "Already Picked",
                admissionNumber = "SPS-102",
                className = "Class 5",
                section = "B",
                pickupAddress = "Bodakdev Gate",
                dropAddress = "Bodakdev Gate",
                stopName = "Bodakdev Cross Road",
                stopOrder = 2,
                stopLat = 23.0398,
                stopLng = 72.5126,
                geofenceRadiusM = 75,
                expectedArrivalTime = "07:23",
                guardianSummary = "Parent",
            ),
        )

        val inside = GeofenceEngine.detectLocalGeofenceMatches(23.03985, 72.51265, "MORNING", students)
        assertEquals(1, inside.size)
        assertEquals("st1", inside[0].studentId)

        val farAway = GeofenceEngine.detectLocalGeofenceMatches(23.0342, 72.5364, "MORNING", students)
        assertEquals(0, farAway.size)
    }
}
