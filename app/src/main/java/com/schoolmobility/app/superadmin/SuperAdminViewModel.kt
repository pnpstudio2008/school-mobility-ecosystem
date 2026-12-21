package com.schoolmobility.app.superadmin

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.schoolmobility.core.model.SuperAdminOverviewResponse
import com.schoolmobility.core.model.UserProfile
import com.schoolmobility.core.network.NetworkClient
import com.schoolmobility.core.network.SessionManager
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class SuperAdminUiState(
    val isLoggedIn: Boolean = false,
    val user: UserProfile? = null,
    val overview: SuperAdminOverviewResponse? = null,
    val loading: Boolean = false,
    val error: String? = null,
)

class SuperAdminViewModel(application: Application) : AndroidViewModel(application) {
    private val session = SessionManager(application)
    private val api = NetworkClient.createApi(session)

    private val _state = MutableStateFlow(
        SuperAdminUiState(
            isLoggedIn = session.token != null && session.getUser()?.role == "SUPER_ADMIN",
            user = session.getUser(),
        ),
    )
    val state: StateFlow<SuperAdminUiState> = _state.asStateFlow()

    init {
        if (_state.value.isLoggedIn) {
            refresh()
        }
    }

    fun refresh() {
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            try {
                val res = api.getSuperAdminOverview()
                if (res.isSuccessful && res.body() != null) {
                    _state.update { it.copy(overview = res.body(), loading = false) }
                } else {
                    _state.update { it.copy(loading = false, error = NetworkClient.extractErrorMessage(res)) }
                }
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = e.message ?: "Refresh failed") }
            }
        }
    }

    fun logout() {
        session.clear()
        _state.value = SuperAdminUiState(isLoggedIn = false)
    }
}
