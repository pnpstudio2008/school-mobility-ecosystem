package com.schoolmobility.app.auth

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.schoolmobility.core.model.LoginRequest
import com.schoolmobility.core.model.UserProfile
import com.schoolmobility.core.network.NetworkClient
import com.schoolmobility.core.network.SessionManager
import kotlinx.coroutines.launch

enum class AppRoleTab(
    val apiRole: String,
    val label: String,
    val subtitle: String,
    val accent: Color,
    val softBg: Color,
    val icon: ImageVector,
    val defaultEmail: String,
) {
    PARENT(
        "PARENT",
        "Parent",
        "Track your child live after boarding & receive instant alerts",
        Color(0xFF0369A1),
        Color(0xFFE0F2FE),
        Icons.Filled.FamilyRestroom,
        "parent1@schoolmobility.in",
    ),
    DRIVER(
        "DRIVER",
        "Driver",
        "Start morning/afternoon routes & confirm student pickup/drop",
        Color(0xFF0F766E),
        Color(0xFFCCFBF1),
        Icons.Filled.DirectionsBus,
        "driver1@safewheels.in",
    ),
    VENDOR(
        "VENDOR",
        "Vendor",
        "Manage drivers under you & track students per van/bus",
        Color(0xFFB45309),
        Color(0xFFFEF3C7),
        Icons.Filled.LocalShipping,
        "vendor@safewheels.in",
    ),
    SCHOOL_ADMIN(
        "SCHOOL_ADMIN",
        "School Admin",
        "See vendors under your school, drivers per vendor & students",
        Color(0xFF4338CA),
        Color(0xFFE0E7FF),
        Icons.Filled.AdminPanelSettings,
        "school@sunrise.edu.in",
    ),
    SUPER_ADMIN(
        "SUPER_ADMIN",
        "Super Admin",
        "Platform-wide schools, vendors, users & audit logs",
        Color(0xFF0F172A),
        Color(0xFFE2E8F0),
        Icons.Filled.Security,
        "superadmin@schoolmobility.in",
    ),
}

private data class DemoAccount(
    val roleTab: AppRoleTab,
    val displayName: String,
    val detail: String,
    val email: String,
)

private val AllDemoAccounts = listOf(
    DemoAccount(AppRoleTab.PARENT, "Ananya Desai", "Aarav & Diya (2 kids)", "parent1@schoolmobility.in"),
    DemoAccount(AppRoleTab.PARENT, "Vikram Mistry", "Kabir", "parent2@schoolmobility.in"),
    DemoAccount(AppRoleTab.PARENT, "Neha Shah", "Meera", "parent3@schoolmobility.in"),
    DemoAccount(AppRoleTab.PARENT, "Rajesh Mehta", "Rohan", "parent4@schoolmobility.in"),
    DemoAccount(AppRoleTab.DRIVER, "Rameshbhai Patel", "Bus GJ-01-BX-4410", "driver1@safewheels.in"),
    DemoAccount(AppRoleTab.DRIVER, "Mahesh Solanki", "Van GJ-01-SV-8821", "driver2@safewheels.in"),
    DemoAccount(AppRoleTab.VENDOR, "Suresh Parmar", "SafeWheels Fleet Services", "vendor@safewheels.in"),
    DemoAccount(AppRoleTab.SCHOOL_ADMIN, "Dr. Kavita Joshi", "Sunrise Public School", "school@sunrise.edu.in"),
    DemoAccount(AppRoleTab.SUPER_ADMIN, "Parth Desai", "Platform Super Admin", "superadmin@schoolmobility.in"),
)

@Composable
fun UnifiedLoginScreen(
    session: SessionManager,
    onLoginSuccess: (UserProfile) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var selectedTab by remember { mutableStateOf(AppRoleTab.PARENT) }
    var identifier by remember { mutableStateOf(AppRoleTab.PARENT.defaultEmail) }
    var password by remember { mutableStateOf("Password@123") }
    var showPassword by remember { mutableStateOf(false) }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var showAllDemo by remember { mutableStateOf(false) }

    var showServerSettings by remember { mutableStateOf(false) }
    var sbUrl by remember { mutableStateOf(session.supabaseUrl) }
    var sbKey by remember { mutableStateOf(session.supabaseAnonKey) }
    var localUrl by remember { mutableStateOf(session.baseUrl) }
    var isSupabaseMode by remember { mutableStateOf(session.isSupabaseMode) }

    fun performLogin(email: String, pwd: String) {
        scope.launch {
            loading = true
            error = null
            try {
                val (_, res) = NetworkClient.loginWithAutoEndpoint(
                    session,
                    LoginRequest(email.trim(), pwd),
                )
                if (!res.isSuccessful || res.body() == null) {
                    error = NetworkClient.extractErrorMessage(res)
                    loading = false
                    return@launch
                }
                val body = res.body()!!
                session.saveSession(body.accessToken, body.user)
                loading = false
                onLoginSuccess(body.user)
            } catch (e: Exception) {
                error = "Connection failed: ${e.message}"
                loading = false
            }
        }
    }

    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = selectedTab.accent,
            secondary = Color(0xFF0F766E),
            background = Color(0xFFF8FAFC),
        ),
    ) {
        Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp, vertical = 24.dp),
            ) {
                // Header card reacting to selected user role
                Surface(
                    color = selectedTab.accent,
                    shape = RoundedCornerShape(20.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(20.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Surface(
                                color = Color.White.copy(alpha = 0.2f),
                                shape = CircleShape,
                                modifier = Modifier.size(42.dp),
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(selectedTab.icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(22.dp))
                                }
                            }
                            Column {
                                Text(
                                    "School Mobility · ${selectedTab.label}",
                                    style = MaterialTheme.typography.titleLarge,
                                    color = Color.White,
                                    fontWeight = FontWeight.Bold,
                                )
                                Text(
                                    selectedTab.subtitle,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color.White.copy(alpha = 0.85f),
                                )
                            }
                        }
                        Spacer(Modifier.height(10.dp))
                        Text(
                            if (isSupabaseMode) "● Live Backend: Supabase Cloud (HTTPS)" else "● Local Backend: $localUrl",
                            style = MaterialTheme.typography.labelSmall,
                            color = Color.White.copy(alpha = 0.9f),
                        )
                    }
                }

                Spacer(Modifier.height(18.dp))

                Text(
                    "Select User Type",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF0F172A),
                )
                Spacer(Modifier.height(8.dp))

                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    AppRoleTab.entries.forEach { tab ->
                        val selected = selectedTab == tab
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = if (selected) tab.accent else Color.White,
                            border = BorderStroke(1.2.dp, if (selected) tab.accent else Color(0xFFE2E8F0)),
                            modifier = Modifier.clickable {
                                selectedTab = tab
                                identifier = tab.defaultEmail
                                error = null
                            },
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Icon(
                                    tab.icon,
                                    contentDescription = tab.label,
                                    tint = if (selected) Color.White else tab.accent,
                                    modifier = Modifier.size(16.dp),
                                )
                                Text(
                                    tab.label,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = if (selected) Color.White else Color(0xFF334155),
                                )
                            }
                        }
                    }
                }

                Spacer(Modifier.height(16.dp))

                // Unified Login Card
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = Color.White,
                    border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                    shadowElevation = 2.dp,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(18.dp)) {
                        Text(
                            "Sign In to Your Account",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF0F172A),
                        )
                        Spacer(Modifier.height(12.dp))

                        OutlinedTextField(
                            value = identifier,
                            onValueChange = { identifier = it },
                            label = { Text("${selectedTab.label} Email or Phone") },
                            leadingIcon = { Icon(Icons.Filled.Email, contentDescription = null) },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                        )
                        Spacer(Modifier.height(10.dp))
                        OutlinedTextField(
                            value = password,
                            onValueChange = { password = it },
                            label = { Text("Password") },
                            leadingIcon = { Icon(Icons.Filled.Lock, contentDescription = null) },
                            trailingIcon = {
                                IconButton(onClick = { showPassword = !showPassword }) {
                                    Icon(
                                        if (showPassword) Icons.Filled.VisibilityOff else Icons.Filled.Visibility,
                                        contentDescription = "Toggle password visibility",
                                    )
                                }
                            },
                            visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                        )

                        error?.let { err ->
                            Spacer(Modifier.height(8.dp))
                            Surface(color = Color(0xFFFEE2E2), shape = RoundedCornerShape(8.dp), modifier = Modifier.fillMaxWidth()) {
                                Text(err, color = Color(0xFF991B1B), style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(10.dp))
                            }
                        }

                        Spacer(Modifier.height(14.dp))
                        Button(
                            onClick = { performLogin(identifier, password) },
                            enabled = !loading && identifier.isNotBlank() && password.isNotBlank(),
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                            shape = RoundedCornerShape(12.dp),
                        ) {
                            Text(
                                if (loading) "Signing in..." else "Sign In as ${selectedTab.label}",
                                fontWeight = FontWeight.Bold,
                            )
                        }

                        TextButton(
                            onClick = { showServerSettings = !showServerSettings },
                            modifier = Modifier.align(Alignment.CenterHorizontally),
                        ) {
                            Text(if (showServerSettings) "Hide Backend Settings" else "Backend Settings")
                        }

                        if (showServerSettings) {
                            OutlinedTextField(value = sbUrl, onValueChange = { sbUrl = it }, label = { Text("Supabase Project URL") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                            Spacer(Modifier.height(6.dp))
                            OutlinedTextField(value = sbKey, onValueChange = { sbKey = it }, label = { Text("Supabase Anon Key") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                            Spacer(Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                Button(
                                    onClick = {
                                        session.supabaseUrl = sbUrl
                                        session.supabaseAnonKey = sbKey
                                        session.forceLocalBackend = false
                                        isSupabaseMode = session.isSupabaseMode
                                    },
                                    modifier = Modifier.weight(1f),
                                ) { Text("Use Supabase", style = MaterialTheme.typography.labelSmall) }
                                OutlinedButton(
                                    onClick = {
                                        session.baseUrl = localUrl
                                        session.forceLocalBackend = true
                                        isSupabaseMode = session.isSupabaseMode
                                    },
                                    modifier = Modifier.weight(1f),
                                ) { Text("Use Local API", style = MaterialTheme.typography.labelSmall) }
                            }
                            Spacer(Modifier.height(6.dp))
                            OutlinedTextField(value = localUrl, onValueChange = { localUrl = it }, label = { Text("Local Backend URL") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                        }
                    }
                }

                Spacer(Modifier.height(18.dp))

                // Quick Demo Users Panel
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        if (showAllDemo) "All 9 Demo Users" else "Quick ${selectedTab.label} Sign-In",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF0F172A),
                    )
                    TextButton(onClick = { showAllDemo = !showAllDemo }) {
                        Text(if (showAllDemo) "Show Selected Role" else "Show All 9 Users", style = MaterialTheme.typography.labelSmall)
                    }
                }

                val visibleAccounts = if (showAllDemo) AllDemoAccounts else AllDemoAccounts.filter { it.roleTab == selectedTab }
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    visibleAccounts.forEach { acc ->
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = Color.White,
                            border = BorderStroke(1.dp, acc.roleTab.accent.copy(alpha = 0.25f)),
                            modifier = Modifier.fillMaxWidth().clickable(enabled = !loading) {
                                selectedTab = acc.roleTab
                                identifier = acc.email
                                password = "Password@123"
                                performLogin(acc.email, "Password@123")
                            },
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 11.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Surface(color = acc.roleTab.softBg, shape = RoundedCornerShape(8.dp), modifier = Modifier.size(36.dp)) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(acc.roleTab.icon, contentDescription = null, tint = acc.roleTab.accent, modifier = Modifier.size(18.dp))
                                    }
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(acc.displayName, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold, color = Color(0xFF0F172A))
                                    Text("${acc.roleTab.label} · ${acc.detail}", style = MaterialTheme.typography.labelSmall, color = Color(0xFF64748B))
                                }
                                Text(
                                    "Tap Login",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = acc.roleTab.accent,
                                )
                            }
                        }
                    }
                }

                Spacer(Modifier.height(14.dp))
                Text(
                    "School Mobility · v1.5 · Demo password: Password@123",
                    style = MaterialTheme.typography.labelSmall,
                    color = Color(0xFF94A3B8),
                    modifier = Modifier.align(Alignment.CenterHorizontally),
                )
            }
        }
    }
}
