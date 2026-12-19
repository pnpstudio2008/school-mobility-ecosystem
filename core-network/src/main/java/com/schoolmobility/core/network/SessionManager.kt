package com.schoolmobility.core.network

import android.content.Context
import com.google.gson.Gson
import com.schoolmobility.core.BuildConfig
import com.schoolmobility.core.model.UserProfile

class SessionManager(context: Context) {
    private val prefs = context.getSharedPreferences("sme_session_prefs", Context.MODE_PRIVATE)
    private val gson = Gson()

    companion object {
        const val DEFAULT_BASE_URL = "http://10.0.2.2:3000/"
        val DEFAULT_SUPABASE_URL: String = BuildConfig.DEFAULT_SUPABASE_URL
        val DEFAULT_SUPABASE_ANON_KEY: String = BuildConfig.DEFAULT_SUPABASE_ANON_KEY
        private const val KEY_TOKEN = "jwt_token"
        private const val KEY_USER = "user_profile"
        private const val KEY_BASE_URL = "api_base_url"
        private const val KEY_SUPABASE_URL = "supabase_url"
        private const val KEY_SUPABASE_ANON_KEY = "supabase_anon_key"
        private const val KEY_FORCE_LOCAL = "force_local_backend"
    }

    var token: String?
        get() = prefs.getString(KEY_TOKEN, null)
        set(value) = prefs.edit().putString(KEY_TOKEN, value).apply()

    var baseUrl: String
        get() = prefs.getString(KEY_BASE_URL, DEFAULT_BASE_URL) ?: DEFAULT_BASE_URL
        set(value) {
            val trimmed = value.trim()
            val normalized = if (trimmed.endsWith("/")) trimmed else "$trimmed/"
            prefs.edit().putString(KEY_BASE_URL, normalized).apply()
        }

    var supabaseUrl: String
        get() {
            val saved = prefs.getString(KEY_SUPABASE_URL, null)?.trim()
            val raw = if (!saved.isNullOrEmpty()) saved else DEFAULT_SUPABASE_URL.trim()
            return if (raw.isEmpty() || raw.endsWith("/")) raw else "$raw/"
        }
        set(value) {
            val trimmed = value.trim()
            val normalized = if (trimmed.isEmpty() || trimmed.endsWith("/")) trimmed else "$trimmed/"
            prefs.edit().putString(KEY_SUPABASE_URL, normalized).apply()
        }

    var supabaseAnonKey: String
        get() {
            val saved = prefs.getString(KEY_SUPABASE_ANON_KEY, null)?.trim()
            return if (!saved.isNullOrEmpty()) saved else DEFAULT_SUPABASE_ANON_KEY.trim()
        }
        set(value) = prefs.edit().putString(KEY_SUPABASE_ANON_KEY, value.trim()).apply()

    var forceLocalBackend: Boolean
        get() = prefs.getBoolean(KEY_FORCE_LOCAL, false)
        set(value) = prefs.edit().putBoolean(KEY_FORCE_LOCAL, value).apply()

    val isSupabaseConfigured: Boolean
        get() = supabaseUrl.startsWith("https://") && supabaseAnonKey.isNotBlank()

    val isSupabaseMode: Boolean
        get() = isSupabaseConfigured && !forceLocalBackend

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
        val currentSbUrl = prefs.getString(KEY_SUPABASE_URL, null)
        val currentSbKey = prefs.getString(KEY_SUPABASE_ANON_KEY, null)
        val currentForceLocal = forceLocalBackend
        prefs.edit().clear()
            .putString(KEY_BASE_URL, currentUrl)
            .putBoolean(KEY_FORCE_LOCAL, currentForceLocal)
            .apply {
                if (currentSbUrl != null) putString(KEY_SUPABASE_URL, currentSbUrl)
                if (currentSbKey != null) putString(KEY_SUPABASE_ANON_KEY, currentSbKey)
            }
            .apply()
    }
}
