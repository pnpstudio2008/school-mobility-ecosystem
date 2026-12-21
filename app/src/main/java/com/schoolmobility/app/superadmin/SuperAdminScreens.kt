package com.schoolmobility.app.superadmin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

private val SuperAccent = Color(0xFF0F172A)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SuperAdminAppRoot(vm: SuperAdminViewModel) {
    val state by vm.state.collectAsState()
    var tab by remember { mutableIntStateOf(0) }

    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = SuperAccent,
            secondary = Color(0xFF0F766E),
            background = Color(0xFFF8FAFC),
        ),
    ) {
        Scaffold(
            topBar = {
                TopAppBar(
                    title = {
                        Column {
                            Text("Platform Super Admin", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            Text(state.user?.fullName ?: "School Mobility Platform", style = MaterialTheme.typography.labelSmall, color = Color.Gray)
                        }
                    },
                    actions = {
                        IconButton(onClick = { vm.refresh() }) { Icon(Icons.Filled.Refresh, contentDescription = "Refresh") }
                        IconButton(onClick = { vm.logout() }) { Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = "Sign Out") }
                    },
                )
            },
            bottomBar = {
                NavigationBar {
                    NavigationBarItem(selected = tab == 0, onClick = { tab = 0 }, icon = { Icon(Icons.Filled.Dashboard, null) }, label = { Text("Platform") })
                    NavigationBarItem(selected = tab == 1, onClick = { tab = 1 }, icon = { Icon(Icons.Filled.History, null) }, label = { Text("Audit Logs") })
                }
            },
        ) { padding ->
            val ov = state.overview
            if (state.loading && ov == null) {
                Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            } else if (state.error != null && ov == null) {
                Box(Modifier.fillMaxSize().padding(padding).padding(24.dp), contentAlignment = Alignment.Center) {
                    Text(state.error!!, color = MaterialTheme.colorScheme.error)
                }
            } else if (ov != null) {
                when (tab) {
                    0 -> LazyColumn(
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                        modifier = Modifier.padding(padding),
                    ) {
                        item {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                SuperKpi("Schools", "${ov.kpis.totalSchools}", Color(0xFF4338CA), Modifier.weight(1f))
                                SuperKpi("Vendors", "${ov.kpis.totalVendors}", Color(0xFFB45309), Modifier.weight(1f))
                                SuperKpi("Drivers", "${ov.kpis.totalDrivers}", Color(0xFF0F766E), Modifier.weight(1f))
                                SuperKpi("Users", "${ov.kpis.totalUsers}", SuperAccent, Modifier.weight(1f))
                            }
                        }
                        item {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                SuperKpi("Vehicles", "${ov.kpis.totalVehicles}", Color(0xFF334155), Modifier.weight(1f))
                                SuperKpi("Students", "${ov.kpis.totalStudents}", Color(0xFF0369A1), Modifier.weight(1f))
                                SuperKpi("Live Trips", "${ov.kpis.activeTrips}", Color(0xFF15803D), Modifier.weight(1f))
                                SuperKpi("Alerts", "${ov.kpis.openEmergencies}", Color(0xFFDC2626), Modifier.weight(1f))
                            }
                        }
                        item { Text("Schools (${ov.schools.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold) }
                        items(ov.schools, key = { it.id }) { sc ->
                            Surface(shape = RoundedCornerShape(14.dp), color = Color.White, border = BorderStroke(1.dp, Color(0xFFE2E8F0)), modifier = Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(14.dp)) {
                                    Text(sc.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                    Text("${sc.city}, ${sc.state} · ${sc.code}", style = MaterialTheme.typography.labelSmall, color = Color(0xFF64748B))
                                    Spacer(Modifier.height(6.dp))
                                    Text("Vendors: ${sc.vendorCount}  ·  Drivers: ${sc.driverCount}  ·  Vans/Buses: ${sc.vehicleCount}  ·  Students: ${sc.studentCount}", style = MaterialTheme.typography.labelMedium, color = Color(0xFF334155))
                                }
                            }
                        }
                        item { Text("Vendors (${ov.vendors.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold) }
                        items(ov.vendors, key = { it.id }) { vn ->
                            Surface(shape = RoundedCornerShape(14.dp), color = Color.White, border = BorderStroke(1.dp, Color(0xFFE2E8F0)), modifier = Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(14.dp)) {
                                    Text(vn.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                    Text("${vn.schoolName} · ${vn.contactName} (${vn.contactPhone})", style = MaterialTheme.typography.labelSmall, color = Color(0xFF64748B))
                                    Spacer(Modifier.height(6.dp))
                                    Text("Drivers: ${vn.driverCount}  ·  Vehicles: ${vn.vehicleCount}  ·  Students: ${vn.studentCount}", style = MaterialTheme.typography.labelMedium, color = Color(0xFF334155))
                                }
                            }
                        }
                    }
                    1 -> LazyColumn(
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.padding(padding),
                    ) {
                        item { Text("Recent System Audit Logs", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold) }
                        items(ov.recentAuditLogs, key = { it.id }) { log ->
                            Surface(shape = RoundedCornerShape(12.dp), color = Color.White, border = BorderStroke(1.dp, Color(0xFFE2E8F0)), modifier = Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(12.dp)) {
                                    Text(log.action, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold)
                                    Text("${log.actorName ?: "System"} (${log.actorRole ?: "—"}) · ${log.entityType ?: ""}", style = MaterialTheme.typography.labelSmall, color = Color(0xFF64748B))
                                    Text(log.createdAt.take(19).replace('T', ' '), style = MaterialTheme.typography.labelSmall, color = Color(0xFF94A3B8))
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SuperKpi(label: String, value: String, color: Color, modifier: Modifier = Modifier) {
    Surface(modifier = modifier, shape = RoundedCornerShape(12.dp), color = Color.White, border = BorderStroke(1.dp, Color(0xFFE2E8F0))) {
        Column(Modifier.padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(value, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = color)
            Text(label, style = MaterialTheme.typography.labelSmall, color = Color(0xFF64748B))
        }
    }
}
