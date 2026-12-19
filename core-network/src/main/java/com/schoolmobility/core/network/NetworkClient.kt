package com.schoolmobility.core.network

import com.schoolmobility.core.model.LoginRequest
import com.schoolmobility.core.model.LoginResponse
import io.socket.client.IO
import io.socket.client.Socket
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import org.json.JSONObject
import retrofit2.Response
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit

object NetworkClient {
    fun createApi(session: SessionManager): ApiService {
        if (session.isSupabaseMode) {
            return createSupabaseApi(session)
        }
        return createLocalApi(session)
    }

    fun createSupabaseApi(session: SessionManager): ApiService {
        val logging = HttpLoggingInterceptor().apply {
            level = HttpLoggingInterceptor.Level.BASIC
        }
        val anonKey = session.supabaseAnonKey
        val client = OkHttpClient.Builder()
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(25, TimeUnit.SECONDS)
            .addInterceptor { chain ->
                val reqBuilder = chain.request().newBuilder()
                    .addHeader("apikey", anonKey)
                    .addHeader("Authorization", "Bearer $anonKey")
                    .addHeader("Content-Type", "application/json")
                chain.proceed(reqBuilder.build())
            }
            .addInterceptor(logging)
            .build()

        val rpc = Retrofit.Builder()
            .baseUrl(session.supabaseUrl)
            .client(client)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(SupabaseRpcService::class.java)

        return SupabaseApiAdapter(session, rpc)
    }

    private fun createLocalApi(session: SessionManager): ApiService {
        val logging = HttpLoggingInterceptor().apply {
            level = HttpLoggingInterceptor.Level.BASIC
        }
        val client = OkHttpClient.Builder()
            .connectTimeout(5, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .addInterceptor { chain ->
                val reqBuilder = chain.request().newBuilder()
                session.token?.let { token ->
                    reqBuilder.addHeader("Authorization", "Bearer $token")
                }
                chain.proceed(reqBuilder.build())
            }
            .addInterceptor(logging)
            .build()

        return Retrofit.Builder()
            .baseUrl(session.baseUrl)
            .client(client)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(ApiService::class.java)
    }

    suspend fun loginWithAutoEndpoint(
        session: SessionManager,
        request: LoginRequest,
    ): Pair<ApiService, Response<LoginResponse>> {
        if (session.isSupabaseMode) {
            val sbApi = createSupabaseApi(session)
            val res = sbApi.login(request)
            return sbApi to res
        }

        val candidates = linkedSetOf(
            session.baseUrl,
            "http://127.0.0.1:3000/",
            "http://10.0.2.2:3000/",
        )
        var lastException: Exception? = null
        for (url in candidates) {
            session.baseUrl = url
            val candidateApi = createLocalApi(session)
            try {
                val res = candidateApi.login(request)
                return candidateApi to res
            } catch (e: Exception) {
                lastException = e
            }
        }
        throw (lastException ?: IllegalStateException("Unable to reach backend server"))
    }

    fun createSocket(session: SessionManager): Socket? {
        if (session.isSupabaseMode) return null
        val token = session.token ?: return null
        val url = session.baseUrl.removeSuffix("/")
        val opts = IO.Options().apply {
            auth = mapOf("token" to "Bearer $token")
            reconnection = true
            transports = arrayOf("websocket", "polling")
        }
        return IO.socket(url, opts)
    }

    fun extractErrorMessage(response: Response<*>): String {
        return try {
            val raw = response.errorBody()?.string() ?: return "HTTP ${response.code()}"
            val json = JSONObject(raw)
            json.optString("message", raw)
        } catch (_: Exception) {
            "HTTP ${response.code()}"
        }
    }
}
