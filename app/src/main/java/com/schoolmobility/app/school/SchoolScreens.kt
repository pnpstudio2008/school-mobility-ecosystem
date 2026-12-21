package com.schoolmobility.app.school

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.schoolmobility.core.model.*

private val SchoolAccent = Color(0xFF4338CA)
private val SchoolAccentSoft = Color(0xFFE0E7FF)

@Composable
fun SchoolAppRoot(
    vm: SchoolViewModel,
    onSwitchRole: (() -> Unit)? = null,
) {
    val state by vm.state.collectAsState()

    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = SchoolAccent,
            secondary = Color(0xFF0F766E),
            background = Color(0xFFF8FAFC),
        ),
    ) {
        Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            if (!state.isLoggedIn) {
                SchoolLoginScreen(state = state, vm = vm, onSwitchRole = onSwitchRole)
            } else {
                SchoolMainShell(state = state, vm = vm)
            }
        }
    }
}

@Composable
private fun SchoolLoginScreen(
    state: SchoolUiState,
    vm: SchoolViewModel,
    onSwitchRole: (() -> Unit)? = null,
) {
    var identifier by remember { mutableStateOf("school@sunrise.edu.in") }
    var password by remember { mutableStateOf("Password@123") }
    var serverUrl by remember { mutableStateOf(state.baseUrl) }
    var sbUrl by remember { mutableStateOf(state.supabaseUrl) }
    var sbKey by remember { mutableStateOf(state.supabaseAnonKey) }
    var showServerField by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        if (onSwitchRole != null) {
            TextButton(
                onClick = onSwitchRole,
                contentPadding = PaddingValues(horizontal = 0.dp, vertical = 4.dp),
            ) {
                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Change user type", modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Change User Type")
            }
            Spacer(Modifier.height(8.dp))
        }

        Surface(
            color = SchoolAccent,
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(20.dp)) {
                Text(
                    "School Mobility · Admin",
                    style = MaterialTheme.typography.headlineSmall,
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    "School-wide live monitoring, vendors, students & alerts",
                    style = MaterialTheme.typography.bodySmall,
                    color = Color(0xFFC7D2FE),
                )
                Spacer(Modifier.height(8.dp))
                Text(
                    if (state.isSupabaseMode) "● Backend: Supabase Cloud (HTTPS)" else "● Backend: Local Server (${state.baseUrl})",
                    style = MaterialTheme.typography.labelSmall,
                    color = Color(0xFFE0E7FF),
                )
            }
        }

        Spacer(Modifier.height(20.dp))

        OutlinedTextField(
            value = identifier,
            onValueChange = { identifier = it },
            label = { Text("School Admin Email or Phone") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
        )
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("Password") },
            visualTransformation = PasswordVisualTransformation(),
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
        )

        if (showServerField) {
            Spacer(Modifier.height(12.dp))
            OutlinedTextField(
                value = sbUrl,
                onValueChange = { sbUrl = it },
                label = { Text("Supabase Project URL") },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
            )
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = sbKey,
                onValueChange = { sbKey = it },
                label = { Text("Supabase Anon Key") },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
            )
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Button(onClick = { vm.configureSupabase(sbUrl, sbKey) }, modifier = Modifier.weight(1f)) {
                    Text("Use Supabase", style = MaterialTheme.typography.labelSmall)
                }
                OutlinedButton(onClick = { vm.updateBaseUrl(serverUrl) }, modifier = Modifier.weight(1f)) {
                    Text("Use Local API", style = MaterialTheme.typography.labelSmall)
                }
            }
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = serverUrl,
                onValueChange = {
                    serverUrl = it
                    vm.updateBaseUrl(it)
                },
                label = { Text("Local Backend URL") },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
            )
        }

        TextButton(onClick = { showServerField = !showServerField }) {
            Text(
                if (showServerField) "Hide Backend Settings"
                else if (state.isSupabaseMode) "Backend Settings (Supabase Cloud)"
                else "Backend Settings (Local Server)",
            )
        }

        state.error?.let { err ->
            Spacer(Modifier.height(6.dp))
            Text(err, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        }

        Spacer(Modifier.height(12.dp))
        Button(
            onClick = { vm.login(identifier, password) },
            enabled = !state.loading,
            modifier = Modifier.fillMaxWidth().height(50.dp),
            shape = RoundedCornerShape(12.dp),
        ) {
            Text(if (state.loading) "Signing in..." else "Sign In", fontWeight = FontWeight.Bold)
        }

        Spacer(Modifier.height(20.dp))
        Text("Quick Demo School Admin Sign-In", style = MaterialTheme.typography.labelMedium, color = Color.Gray)
        Spacer(Modifier.height(8.dp))
        OutlinedButton(
            onClick = {
                identifier = "school@sunrise.edu.in"
                password = "Password@123"
                vm.login(identifier, password)
            },
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text("Dr. Kavita Joshi · Sunrise Public School")
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SchoolMainShell(state: SchoolUiState, vm: SchoolViewModel) {
    var tab by remember { mutableIntStateOf(0) }
    val openAlerts = state.overview?.kpis?.openEmergencies ?: 0

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            state.overview?.school?.name ?: "School Admin",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                        )
                        Text(
                            "School Transport Safety Dashboard",
                            style = MaterialTheme.typography.labelSmall,
                            color = Color.Gray,
                        )
                    }
                },
                actions = {
                    IconButton(onClick = { vm.refreshOverview() }) {
                        Icon(Icons.Filled.Refresh, contentDescription = "Refresh")
                    }
                    IconButton(onClick = { vm.logout() }) {
                        Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = "Sign Out")
                    }
                },
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = tab == 0,
                    onClick = { tab = 0 },
                    icon = { Icon(Icons.Filled.Dashboard, contentDescription = "Overview") },
                    label = { Text("Overview") },
                )
                NavigationBarItem(
                    selected = tab == 1,
                    onClick = { tab = 1 },
                    icon = { Icon(Icons.Filled.LocalShipping, contentDescription = "Vendors") },
                    label = { Text("Vendors") },
                )
                NavigationBarItem(
                    selected = tab == 2,
                    onClick = { tab = 2 },
                    icon = { Icon(Icons.Filled.School, contentDescription = "Students") },
                    label = { Text("Students") },
                )
                NavigationBarItem(
                    selected = tab == 3,
                    onClick = { tab = 3 },
                    icon = {
                        BadgedBox(
                            badge = {
                                if (openAlerts > 0) Badge { Text("$openAlerts") }
                            },
                        ) {
                            Icon(Icons.Filled.Warning, contentDescription = "Alerts")
                        }
                    },
                    label = { Text("Alerts") },
                )
            }
        },
    ) { padding ->
        Column(modifier = Modifier.fillMaxSize().padding(padding)) {
            state.messageBanner?.let { msg ->
                Surface(color = Color(0xFFDCFCE7), modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(msg, modifier = Modifier.weight(1f), color = Color(0xFF166534), style = MaterialTheme.typography.bodySmall)
                        TextButton(onClick = { vm.clearBanner() }) { Text("OK") }
                    }
                }
            }
            state.error?.let { err ->
                Surface(color = Color(0xFFFEE2E2), modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(err, modifier = Modifier.weight(1f), color = Color(0xFF991B1B), style = MaterialTheme.typography.bodySmall)
                        TextButton(onClick = { vm.clearBanner() }) { Text("Dismiss") }
                    }
                }
            }

            if (state.loading && state.overview == null) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
            } else {
                val overview = state.overview
                if (overview != null) {
                    when (tab) {
                        0 -> SchoolOverviewTab(overview, onOpenVendors = { tab = 1 })
                        1 -> SchoolVendorsTab(overview.vendors)
                        2 -> SchoolStudentsTab(overview.students)
                        3 -> SchoolAlertsTab(overview.emergencies, onResolve = { vm.resolveEmergency(it) })
                    }
                }
            }
        }
    }
}

@Composable
private fun SchoolOverviewTab(
    overview: SchoolOverviewResponse,
    onOpenVendors: () -> Unit,
) {
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                SchoolKpiCard("Students", "${overview.kpis.totalStudents}", SchoolAccent, Modifier.weight(1f))
                SchoolKpiCard("Vendors", "${overview.kpis.totalVendors}", Color(0xFFB45309), Modifier.weight(1f))
                SchoolKpiCard("Drivers", "${overview.kpis.totalDrivers}", Color(0xFF0F766E), Modifier.weight(1f))
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                SchoolKpiCard("Active Trips", "${overview.kpis.activeTrips}", Color(0xFF0369A1), Modifier.weight(1f))
                SchoolKpiCard("Onboard", "${overview.kpis.studentsOnboardNow}", Color(0xFF15803D), Modifier.weight(1f))
                SchoolKpiCard("Dropped Safe", "${overview.kpis.studentsDroppedSafeToday}", Color(0xFF334155), Modifier.weight(1f))
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Transport Vendors (${overview.vendors.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                TextButton(onClick = onOpenVendors) { Text("View Drivers →", style = MaterialTheme.typography.labelSmall) }
            }
        }
        items(overview.vendors, key = { it.id }) { vendor ->
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = Color.White,
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth().clickable { onOpenVendors() },
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Text(vendor.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    Text("${vendor.contactName} · ${vendor.contactPhone}", style = MaterialTheme.typography.labelSmall, color = Color(0xFF64748B))
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Drivers: ${vendor.driverCount}", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = Color(0xFF0F766E))
                        Text("Vehicles: ${vendor.vehicleCount}", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                        Text("Students: ${vendor.studentCount}", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }

        item {
            Text("Live Trips (${overview.activeTrips.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
        }
        if (overview.activeTrips.isEmpty()) {
            item {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = Color.White,
                    border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        "No trips are currently active right now. Student live counts will appear here automatically once a driver starts a route.",
                        style = MaterialTheme.typography.bodySmall,
                        color = Color(0xFF64748B),
                        modifier = Modifier.padding(16.dp),
                    )
                }
            }
        } else {
            items(overview.activeTrips, key = { it.id }) { trip ->
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = Color.White,
                    border = BorderStroke(1.dp, Color(0xFF0F766E)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Text(trip.routeName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        Text(
                            "${trip.vehicleReg ?: ""} · ${trip.driverName ?: ""} · ${trip.vendorName ?: ""}",
                            style = MaterialTheme.typography.labelSmall,
                            color = Color(0xFF64748B),
                        )
                        Spacer(Modifier.height(6.dp))
                        Text(
                            "Onboard: ${trip.onboardCount}  ·  Waiting: ${trip.waitingCount}  ·  Dropped: ${trip.droppedCount} / ${trip.totalStudents}",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
                            color = Color(0xFF15803D),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun SchoolVendorsTab(vendors: List<SchoolVendorSummary>) {
    var expandedVendorId by remember(vendors) { mutableStateOf(vendors.firstOrNull()?.id) }

    if (vendors.isEmpty()) {
        Box(modifier = Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
            Text("No transport vendors registered under this school.", color = Color(0xFF64748B))
        }
        return
    }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Text(
                "Vendors Under Your School (${vendors.size})",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                color = Color(0xFF0F172A),
            )
            Text(
                "Tap any vendor to see all drivers, vans & student loads under them.",
                style = MaterialTheme.typography.bodySmall,
                color = Color(0xFF64748B),
            )
        }

        items(vendors, key = { it.id }) { vendor ->
            val expanded = expandedVendorId == vendor.id
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = Color.White,
                border = BorderStroke(1.dp, if (expanded) SchoolAccent else Color(0xFFE2E8F0)),
                shadowElevation = 1.dp,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { expandedVendorId = if (expanded) null else vendor.id },
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(vendor.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            Text(
                                "${vendor.contactName} · ${vendor.contactPhone}",
                                style = MaterialTheme.typography.labelSmall,
                                color = Color(0xFF64748B),
                            )
                        }
                        Icon(
                            imageVector = if (expanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                            contentDescription = if (expanded) "Collapse vendor" else "Expand vendor",
                            tint = SchoolAccent,
                        )
                    }

                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        VendorCountChip("${vendor.driverCount} Drivers", Color(0xFF0F766E), Color(0xFFCCFBF1))
                        VendorCountChip("${vendor.vehicleCount} Vans/Buses", Color(0xFFB45309), Color(0xFFFEF3C7))
                        VendorCountChip("${vendor.studentCount} Students", SchoolAccent, SchoolAccentSoft)
                    }

                    if (expanded) {
                        HorizontalDivider(modifier = Modifier.padding(vertical = 12.dp), color = Color(0xFFE2E8F0))

                        Text(
                            "Drivers Under ${vendor.name} (${vendor.drivers.size})",
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF0F172A),
                        )
                        Spacer(Modifier.height(8.dp))

                        if (vendor.drivers.isEmpty()) {
                            Text("No drivers added yet.", style = MaterialTheme.typography.bodySmall, color = Color(0xFF64748B))
                        } else {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                vendor.drivers.forEach { d ->
                                    Surface(
                                        shape = RoundedCornerShape(12.dp),
                                        color = Color(0xFFF8FAFC),
                                        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Column(modifier = Modifier.padding(12.dp)) {
                                            Row(verticalAlignment = Alignment.CenterVertically) {
                                                Text(
                                                    d.fullName,
                                                    style = MaterialTheme.typography.bodyMedium,
                                                    fontWeight = FontWeight.Bold,
                                                    modifier = Modifier.weight(1f),
                                                )
                                                Surface(
                                                    color = if (d.activeRouteName != null) Color(0xFFDCFCE7) else Color(0xFFE2E8F0),
                                                    shape = RoundedCornerShape(999.dp),
                                                ) {
                                                    Text(
                                                        if (d.activeRouteName != null) "ON TRIP" else d.employmentStatus,
                                                        style = MaterialTheme.typography.labelSmall,
                                                        fontWeight = FontWeight.Bold,
                                                        color = if (d.activeRouteName != null) Color(0xFF166534) else Color(0xFF475569),
                                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
                                                    )
                                                }
                                            }
                                            Text(
                                                "${d.mobileNumber} · License ${d.licenseNumber}",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = Color(0xFF64748B),
                                            )
                                            Spacer(Modifier.height(4.dp))
                                            Text(
                                                "Vehicle: ${d.vehicleReg ?: "Unassigned"}" +
                                                    if (d.seatingCapacity != null) " (${d.vehicleCategory?.replace('_', ' ') ?: ""} · ${d.seatingCapacity} seats)" else "",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = Color(0xFF334155),
                                            )
                                            Text(
                                                "Carrying Now: ${d.carryingNowCount}  ·  Assigned Students: ${d.assignedStudentCount}",
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = FontWeight.SemiBold,
                                                color = if (d.carryingNowCount > 0) Color(0xFF15803D) else Color(0xFF475569),
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        if (vendor.vehicles.isNotEmpty()) {
                            Spacer(Modifier.height(14.dp))
                            Text(
                                "Fleet Vehicles (${vendor.vehicles.size})",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF0F172A),
                            )
                            Spacer(Modifier.height(8.dp))
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                vendor.vehicles.forEach { v ->
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Text(
                                            "${v.registrationNumber} · ${v.category.replace('_', ' ')}",
                                            style = MaterialTheme.typography.bodySmall,
                                            fontWeight = FontWeight.Medium,
                                            modifier = Modifier.weight(1f),
                                        )
                                        Text(
                                            "${v.totalAssignedStudents}/${v.seatingCapacity} assigned · ${v.onboardNowCount} onboard",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = Color(0xFF475569),
                                        )
                                    }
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
private fun VendorCountChip(text: String, textColor: Color, bgColor: Color) {
    Surface(color = bgColor, shape = RoundedCornerShape(8.dp)) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.Bold,
            color = textColor,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
        )
    }
}

@Composable
private fun SchoolKpiCard(label: String, value: String, color: Color, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        color = Color.White,
        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
    ) {
        Column(modifier = Modifier.padding(12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(value, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = color)
            Text(label, style = MaterialTheme.typography.labelSmall, color = Color(0xFF64748B))
        }
    }
}

@Composable
private fun SchoolStudentsTab(students: List<SchoolStudentStatusItem>) {
    var filter by remember { mutableStateOf("ALL") }
    val filters = listOf("ALL" to "All", "ONBOARD" to "Onboard", "WAITING" to "Waiting", "DROPPED" to "Dropped")

    val filtered = remember(students, filter) {
        when (filter) {
            "ONBOARD" -> students.filter {
                it.morningStatus in listOf("PICKED_UP", "PICKED_FROM_SCHOOL") ||
                    it.afternoonStatus in listOf("PICKED_UP", "PICKED_FROM_SCHOOL")
            }
            "WAITING" -> students.filter {
                it.morningStatus in listOf(null, "SCHEDULED", "PENDING") ||
                    it.afternoonStatus in listOf("SCHEDULED", "PENDING")
            }
            "DROPPED" -> students.filter {
                it.morningStatus == "DROPPED_AT_SCHOOL" || it.afternoonStatus == "DROPPED_AT_HOME"
            }
            else -> students
        }
    }

    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                filters.forEach { (key, label) ->
                    FilterChip(
                        selected = filter == key,
                        onClick = { filter = key },
                        label = { Text(label, style = MaterialTheme.typography.labelSmall) },
                    )
                }
            }
        }
        items(filtered, key = { it.id }) { st ->
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = Color.White,
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(st.fullName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                            Text("Class ${st.className}-${st.section} · ${st.admissionNumber}", style = MaterialTheme.typography.labelSmall, color = Color(0xFF64748B))
                        }
                        Surface(color = SchoolAccentSoft, shape = RoundedCornerShape(8.dp)) {
                            Text(st.vendorName.substringBefore(" "), style = MaterialTheme.typography.labelSmall, color = SchoolAccent, modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp))
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(
                        "Morning: ${st.morningStatus ?: "SCHEDULED"}  (${st.morningVehicleReg ?: "—"})",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color(0xFF334155),
                    )
                    Text(
                        "Afternoon: ${st.afternoonStatus ?: "SCHEDULED"}  (${st.afternoonVehicleReg ?: "—"})",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color(0xFF334155),
                    )
                    if (!st.guardianSummary.isNullOrBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text("Guardian: ${st.guardianSummary}", style = MaterialTheme.typography.labelSmall, color = Color(0xFF64748B))
                    }
                }
            }
        }
    }
}

@Composable
private fun SchoolAlertsTab(
    emergencies: List<ManagedEmergencyItem>,
    onResolve: (String) -> Unit,
) {
    if (emergencies.isEmpty()) {
        Box(modifier = Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
            Text("No emergency alerts recorded.", color = Color(0xFF64748B))
        }
        return
    }
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        items(emergencies, key = { it.id }) { alert ->
            val isOpen = alert.status == "OPEN"
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = if (isOpen) Color(0xFFFEF2F2) else Color.White,
                border = BorderStroke(1.dp, if (isOpen) Color(0xFFFCA5A5) else Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            alert.emergencyType.replace('_', ' '),
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = if (isOpen) Color(0xFF991B1B) else Color(0xFF334155),
                            modifier = Modifier.weight(1f),
                        )
                        Text(
                            alert.status,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = if (isOpen) Color(0xFFDC2626) else Color(0xFF15803D),
                        )
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(alert.description, style = MaterialTheme.typography.bodySmall)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        listOfNotNull(alert.driverName, alert.vehicleReg, alert.studentName).joinToString(" · "),
                        style = MaterialTheme.typography.labelSmall,
                        color = Color(0xFF64748B),
                    )
                    if (isOpen) {
                        Spacer(Modifier.height(8.dp))
                        Button(onClick = { onResolve(alert.id) }) {
                            Text("Mark Resolved", style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }
        }
    }
}
