package com.schoolmobility.core.network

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
        val logging = HttpLoggingInterceptor().apply {
            level = HttpLoggingInterceptor.Level.BASIC
        }
        val client = OkHttpClient.Builder()
            .connectTimeout(12, TimeUnit.SECONDS)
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

    fun createSocket(session: SessionManager): Socket? {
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
