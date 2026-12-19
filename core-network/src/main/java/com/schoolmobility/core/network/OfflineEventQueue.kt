package com.schoolmobility.core.network

import android.content.Context
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import com.schoolmobility.core.model.RecordEventRequest

data class QueuedTripEvent(
    val tripId: String,
    val event: RecordEventRequest,
)

class OfflineEventQueue(context: Context) {
    private val prefs = context.getSharedPreferences("sme_offline_queue", Context.MODE_PRIVATE)
    private val gson = Gson()
    private val key = "pending_events"

    @Synchronized
    fun enqueue(tripId: String, event: RecordEventRequest) {
        val list = getAll().toMutableList()
        list.add(QueuedTripEvent(tripId, event.copy(syncStatus = "OFFLINE_SYNCED")))
        prefs.edit().putString(key, gson.toJson(list)).apply()
    }

    @Synchronized
    fun getAll(): List<QueuedTripEvent> {
        val raw = prefs.getString(key, null) ?: return emptyList()
        val type = object : TypeToken<List<QueuedTripEvent>>() {}.type
        return runCatching { gson.fromJson<List<QueuedTripEvent>>(raw, type) }.getOrDefault(emptyList())
    }

    @Synchronized
    fun removeForTrip(tripId: String) {
        val remaining = getAll().filter { it.tripId != tripId }
        prefs.edit().putString(key, gson.toJson(remaining)).apply()
    }

    @Synchronized
    fun count(): Int = getAll().size
}
