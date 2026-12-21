package com.schoolmobility.app

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.DirectionsBus
import androidx.compose.material.icons.filled.FamilyRestroom
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import com.schoolmobility.core.network.SessionManager
import com.schoolmobility.driver.ui.DriverAppRoot
import com.schoolmobility.driver.ui.DriverViewModel
import com.schoolmobility.parent.ui.ParentAppRoot
import com.schoolmobility.parent.ui.ParentViewModel

private enum class UserRole {
    PARENT,
    DRIVER,
}

class MainActivity : ComponentActivity() {
    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = true

        val session = SessionManager(this)
        val initialRole = when {
            session.token == null -> null
            session.getUser()?.role == "DRIVER" -> UserRole.DRIVER
            session.getUser()?.role == "PARENT" -> UserRole.PARENT
            else -> null
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            permissionLauncher.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
        }
        if (initialRole == UserRole.DRIVER) {
            requestDriverPermissions()
        }

        setContent {
            var selectedRole by remember { mutableStateOf(initialRole) }

            when (selectedRole) {
                UserRole.PARENT -> {
                    val parentVm: ParentViewModel = viewModel()
                    ParentAppRoot(
                        vm = parentVm,
                        onSwitchRole = { selectedRole = null },
                    )
                }
                UserRole.DRIVER -> {
                    val driverVm: DriverViewModel = viewModel()
                    DriverAppRoot(
                        vm = driverVm,
                        onSwitchRole = { selectedRole = null },
                    )
                }
                null -> {
                    RoleSelectionScreen(
                        isSupabaseMode = session.isSupabaseMode,
                        onSelectParent = { selectedRole = UserRole.PARENT },
                        onSelectDriver = {
                            requestDriverPermissions()
                            selectedRole = UserRole.DRIVER
                        },
                    )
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

@Composable
private fun RoleSelectionScreen(
    isSupabaseMode: Boolean,
    onSelectParent: () -> Unit,
    onSelectDriver: () -> Unit,
) {
    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = Color(0xFF0F766E),
            secondary = Color(0xFF0369A1),
            background = Color(0xFFF8FAFC),
        ),
    ) {
        Surface(
            modifier = Modifier.fillMaxSize(),
            color = MaterialTheme.colorScheme.background,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 24.dp, vertical = 32.dp),
                verticalArrangement = Arrangement.Center,
            ) {
                Surface(
                    color = Color(0xFF0F172A),
                    shape = RoundedCornerShape(20.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(24.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Surface(
                                color = Color(0xFF0F766E),
                                shape = CircleShape,
                                modifier = Modifier.size(40.dp),
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.Filled.VerifiedUser,
                                        contentDescription = null,
                                        tint = Color.White,
                                        modifier = Modifier.size(22.dp),
                                    )
                                }
                            }
                            Column {
                                Text(
                                    text = "School Mobility",
                                    style = MaterialTheme.typography.headlineSmall,
                                    color = Color.White,
                                    fontWeight = FontWeight.Bold,
                                )
                                Text(
                                    text = "Student Safety & Live Commute",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = Color(0xFF94A3B8),
                                )
                            }
                        }
                        Spacer(Modifier.height(14.dp))
                        Text(
                            text = "Every route monitored. Every student accounted for. Every journey recorded.",
                            style = MaterialTheme.typography.bodySmall,
                            color = Color(0xFFE2E8F0),
                        )
                        Spacer(Modifier.height(10.dp))
                        Text(
                            text = if (isSupabaseMode) "● Connected to Supabase Cloud (HTTPS)" else "● Local Backend Mode",
                            style = MaterialTheme.typography.labelSmall,
                            color = Color(0xFF5EEAD4),
                        )
                    }
                }

                Spacer(Modifier.height(28.dp))

                Text(
                    text = "Select who you are",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF0F172A),
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "Choose your account type to continue",
                    style = MaterialTheme.typography.bodySmall,
                    color = Color(0xFF64748B),
                )

                Spacer(Modifier.height(16.dp))

                RoleChoiceCard(
                    title = "Parent / Guardian",
                    subtitle = "Track your child live after boarding, view daily history & receive instant alerts.",
                    accentColor = Color(0xFF0369A1),
                    containerColor = Color(0xFFE0F2FE),
                    icon = Icons.Filled.FamilyRestroom,
                    onClick = onSelectParent,
                )

                Spacer(Modifier.height(14.dp))

                RoleChoiceCard(
                    title = "Driver",
                    subtitle = "Start morning & afternoon routes, confirm student pickup/drop with geofencing & send alerts.",
                    accentColor = Color(0xFF0F766E),
                    containerColor = Color(0xFFCCFBF1),
                    icon = Icons.Filled.DirectionsBus,
                    onClick = onSelectDriver,
                )

                Spacer(Modifier.height(24.dp))

                Text(
                    text = "Single App · v1.2 · You can switch user type anytime from the Sign-In screen.",
                    style = MaterialTheme.typography.labelSmall,
                    color = Color(0xFF94A3B8),
                )
            }
        }
    }
}

@Composable
private fun RoleChoiceCard(
    title: String,
    subtitle: String,
    accentColor: Color,
    containerColor: Color,
    icon: ImageVector,
    onClick: () -> Unit,
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(18.dp),
        color = Color.White,
        border = BorderStroke(1.5.dp, accentColor.copy(alpha = 0.25f)),
        shadowElevation = 2.dp,
    ) {
        Row(
            modifier = Modifier.padding(18.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Surface(
                color = containerColor,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.size(56.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = icon,
                        contentDescription = title,
                        tint = accentColor,
                        modifier = Modifier.size(30.dp),
                    )
                }
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF0F172A),
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = Color(0xFF475569),
                )
            }
            Icon(
                imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                contentDescription = "Continue as $title",
                tint = accentColor,
            )
        }
    }
}
