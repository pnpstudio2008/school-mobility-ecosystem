package com.schoolmobility.core.network

import android.content.Context
import com.google.gson.Gson
import com.schoolmobility.core.model.UserProfile

class SessionManager(context: Context) {
    private val prefs = context.getSharedPreferences("sme_session_prefs", Context.MODE_PRIVATE)
    private val gson = Gson()

    companion object {
        const val DEFAULT_BASE_URL = "http://10.0.2.2:3000/"
        private const val KEY_TOKEN = "jwt_token"
        private const val KEY_USER = "user_profile"
        private const val KEY_BASE_URL = "api_base_url"
    }

    var token: String?
        get() = prefs.getString(KEY_TOKEN, null)
        set(value) = prefs.edit().putString(KEY_TOKEN, value).apply()

    var baseUrl: String
        get() = prefs.getString(KEY_BASE_URL, DEFAULT_BASE_URL) ?: DEFAULT_BASE_URL
        set(value) {
            val normalized = if (value.endsWith("/")) value else "$value/"
            prefs.edit().putString(KEY_BASE_URL, normalized).apply()
        }

    fun saveSession(jwt: String, user: UserProfile) {
        prefs.edit()
            .putString(KEY_TOKEN, jwt)
            .putString(KEY_USER, gson.toJson(user))
            .apply()
    }

    fun getUser(): UserProfile? {
        val json = prefs.getString(KEY_USER, null) ?: return null
        return runCatching { gson.fromJson(json, UserProfile::class.java) }.getOrNull()
    }

    fun clear() {
        val currentUrl = baseUrl
        prefs.edit().clear().putString(KEY_BASE_URL, currentUrl).apply()
    }
}
