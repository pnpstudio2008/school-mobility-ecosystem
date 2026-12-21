package com.schoolmobility.app

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.*
import androidx.core.view.WindowCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import com.schoolmobility.app.auth.UnifiedLoginScreen
import com.schoolmobility.app.school.SchoolAppRoot
import com.schoolmobility.app.school.SchoolViewModel
import com.schoolmobility.app.superadmin.SuperAdminAppRoot
import com.schoolmobility.app.superadmin.SuperAdminViewModel
import com.schoolmobility.app.vendor.VendorAppRoot
import com.schoolmobility.app.vendor.VendorViewModel
import com.schoolmobility.core.model.UserProfile
import com.schoolmobility.core.network.SessionManager
import com.schoolmobility.driver.ui.DriverAppRoot
import com.schoolmobility.driver.ui.DriverViewModel
import com.schoolmobility.parent.ui.ParentAppRoot
import com.schoolmobility.parent.ui.ParentViewModel

class MainActivity : ComponentActivity() {
    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = true

        val session = SessionManager(this)
        val initialUser: UserProfile? = if (session.token != null) session.getUser() else null

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            permissionLauncher.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
        }
        if (initialUser?.role == "DRIVER") {
            requestDriverPermissions()
        }

        setContent {
            var activeUser by remember { mutableStateOf(initialUser) }

            val user = activeUser
            if (user == null) {
                UnifiedLoginScreen(
                    session = session,
                    onLoginSuccess = { loggedInUser ->
                        if (loggedInUser.role == "DRIVER") {
                            requestDriverPermissions()
                        }
                        activeUser = loggedInUser
                    },
                )
            } else {
                when (user.role) {
                    "PARENT" -> {
                        val vm: ParentViewModel = viewModel(key = "parent_${user.userId}")
                        val st by vm.state.collectAsState()
                        LaunchedEffect(st.isLoggedIn) {
                            if (!st.isLoggedIn) activeUser = null
                        }
                        ParentAppRoot(vm = vm, onSwitchRole = { vm.logout() })
                    }
                    "DRIVER" -> {
                        val vm: DriverViewModel = viewModel(key = "driver_${user.userId}")
                        val st by vm.state.collectAsState()
                        LaunchedEffect(st.isLoggedIn) {
                            if (!st.isLoggedIn) activeUser = null
                        }
                        DriverAppRoot(vm = vm, onSwitchRole = { vm.logout() })
                    }
                    "VENDOR" -> {
                        val vm: VendorViewModel = viewModel(key = "vendor_${user.userId}")
                        val st by vm.state.collectAsState()
                        LaunchedEffect(st.isLoggedIn) {
                            if (!st.isLoggedIn) activeUser = null
                        }
                        VendorAppRoot(vm = vm, onSwitchRole = { vm.logout() })
                    }
                    "SCHOOL_ADMIN" -> {
                        val vm: SchoolViewModel = viewModel(key = "school_${user.userId}")
                        val st by vm.state.collectAsState()
                        LaunchedEffect(st.isLoggedIn) {
                            if (!st.isLoggedIn) activeUser = null
                        }
                        SchoolAppRoot(vm = vm, onSwitchRole = { vm.logout() })
                    }
                    "SUPER_ADMIN" -> {
                        val vm: SuperAdminViewModel = viewModel(key = "super_${user.userId}")
                        val st by vm.state.collectAsState()
                        LaunchedEffect(st.isLoggedIn) {
                            if (!st.isLoggedIn) activeUser = null
                        }
                        SuperAdminAppRoot(vm = vm)
                    }
                    else -> {
                        session.clear()
                        activeUser = null
                    }
                }
            }
        }
    }

    private fun requestDriverPermissions() {
        val perms = buildList {
            add(Manifest.permission.ACCESS_FINE_LOCATION)
            add(Manifest.permission.ACCESS_COARSE_LOCATION)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }.toTypedArray()
        permissionLauncher.launch(perms)
    }
}
