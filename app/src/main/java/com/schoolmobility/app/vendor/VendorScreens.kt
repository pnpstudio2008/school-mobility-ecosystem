package com.schoolmobility.app.vendor

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.schoolmobility.core.model.*

private val VendorAccent = Color(0xFFB45309)
private val VendorAccentSoft = Color(0xFFFEF3C7)

@Composable
fun VendorAppRoot(
    vm: VendorViewModel,
    onSwitchRole: (() -> Unit)? = null,
) {
    val state by vm.state.collectAsState()

    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = VendorAccent,
            secondary = Color(0xFF0F766E),
            background = Color(0xFFF8FAFC),
        ),
    ) {
        Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            if (!state.isLoggedIn) {
                VendorLoginScreen(state = state, vm = vm, onSwitchRole = onSwitchRole)
            } else {
                VendorMainShell(state = state, vm = vm)
            }
        }
    }
}

@Composable
private fun VendorLoginScreen(
    state: VendorUiState,
    vm: VendorViewModel,
    onSwitchRole: (() -> Unit)? = null,
) {
    var identifier by remember { mutableStateOf("vendor@safewheels.in") }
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
            color = VendorAccent,
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(20.dp)) {
                Text(
                    "School Mobility · Vendor",
                    style = MaterialTheme.typography.headlineSmall,
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    "Manage drivers, vans/buses & live student counts",
                    style = MaterialTheme.typography.bodySmall,
                    color = Color(0xFFFDE68A),
                )
                Spacer(Modifier.height(8.dp))
                Text(
                    if (state.isSupabaseMode) "● Backend: Supabase Cloud (HTTPS)" else "● Backend: Local Server (${state.baseUrl})",
                    style = MaterialTheme.typography.labelSmall,
                    color = Color(0xFFFEF3C7),
                )
            }
        }

        Spacer(Modifier.height(20.dp))

        OutlinedTextField(
            value = identifier,
            onValueChange = { identifier = it },
            label = { Text("Vendor Email or Phone") },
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
        Text("Quick Demo Vendor Sign-In", style = MaterialTheme.typography.labelMedium, color = Color.Gray)
        Spacer(Modifier.height(8.dp))
        OutlinedButton(
            onClick = {
                identifier = "vendor@safewheels.in"
                password = "Password@123"
                vm.login(identifier, password)
            },
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text("Suresh Parmar · SafeWheels Fleet Services")
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun VendorMainShell(state: VendorUiState, vm: VendorViewModel) {
    var tab by remember { mutableIntStateOf(0) }
    var showAddDriverDialog by remember { mutableStateOf(false) }
    var assignTargetDriver by remember { mutableStateOf<VendorDriverItem?>(null) }

    val openAlerts = state.overview?.kpis?.openEmergencies ?: 0

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            state.overview?.vendor?.name ?: "Vendor Fleet",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                        )
                        Text(
                            state.overview?.vendor?.schoolName ?: "Transport Vendor Console",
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
        floatingActionButton = {
            if (tab == 1) {
                ExtendedFloatingActionButton(
                    onClick = { showAddDriverDialog = true },
                    icon = { Icon(Icons.Filled.PersonAdd, contentDescription = null) },
                    text = { Text("Add Driver") },
                    containerColor = VendorAccent,
                    contentColor = Color.White,
                )
            }
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = tab == 0,
                    onClick = { tab = 0 },
                    icon = { Icon(Icons.Filled.DirectionsBus, contentDescription = "Vans") },
                    label = { Text("Vans & Fleet") },
                )
                NavigationBarItem(
                    selected = tab == 1,
                    onClick = { tab = 1 },
                    icon = { Icon(Icons.Filled.Badge, contentDescription = "Drivers") },
                    label = { Text("Drivers") },
                )
                NavigationBarItem(
                    selected = tab == 2,
                    onClick = { tab = 2 },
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
                        0 -> VendorFleetTab(overview)
                        1 -> VendorDriversTab(
                            drivers = overview.drivers,
                            onAssignVehicle = { assignTargetDriver = it },
                        )
                        2 -> VendorAlertsTab(
                            emergencies = overview.emergencies,
                            onResolve = { vm.resolveEmergency(it) },
                        )
                    }
                }
            }
        }
    }

    if (showAddDriverDialog) {
        AddDriverDialog(
            vehicles = state.overview?.vehicles ?: emptyList(),
            onDismiss = { showAddDriverDialog = false },
            onSubmit = { req ->
                showAddDriverDialog = false
                vm.addDriver(req)
            },
        )
    }

    assignTargetDriver?.let { target ->
        AssignVehicleDialog(
            driver = target,
            vehicles = state.overview?.vehicles ?: emptyList(),
            onDismiss = { assignTargetDriver = null },
            onSelect = { vehicleId ->
                assignTargetDriver = null
                vm.assignDriverVehicle(target.id, vehicleId, target.fullName)
            },
        )
    }
}

@Composable
private fun VendorFleetTab(overview: VendorOverviewResponse) {
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                VendorKpiCard("Vehicles", "${overview.kpis.totalVehicles}", Color(0xFFB45309), Modifier.weight(1f))
                VendorKpiCard("Drivers", "${overview.kpis.totalDrivers}", Color(0xFF0F766E), Modifier.weight(1f))
                VendorKpiCard("Active", "${overview.kpis.activeTrips}", Color(0xFF0369A1), Modifier.weight(1f))
                VendorKpiCard("Onboard", "${overview.kpis.studentsOnboardNow}", Color(0xFF15803D), Modifier.weight(1f))
            }
        }

        item {
            Text(
                "Vans & Buses · Student Load",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                color = Color(0xFF0F172A),
                modifier = Modifier.padding(top = 6.dp),
            )
        }

        items(overview.vehicles, key = { it.id }) { vehicle ->
            VendorVehicleCard(vehicle)
        }

        if (overview.routes.isNotEmpty()) {
            item {
                Text(
                    "Morning & Afternoon Routes",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF0F172A),
                    modifier = Modifier.padding(top = 8.dp),
                )
            }
            items(overview.routes, key = { it.id }) { route ->
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = Color.White,
                    border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(route.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                            Text(
                                "${route.direction} · ${route.driverName ?: "Unassigned"} · ${route.vehicleReg ?: "No vehicle"}",
                                style = MaterialTheme.typography.labelSmall,
                                color = Color(0xFF64748B),
                            )
                        }
                        Surface(color = VendorAccentSoft, shape = RoundedCornerShape(8.dp)) {
                            Text(
                                "${route.assignedStudents} students",
                                style = MaterialTheme.typography.labelSmall,
                                color = VendorAccent,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun VendorKpiCard(label: String, value: String, color: Color, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        color = Color.White,
        border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
    ) {
        Column(modifier = Modifier.padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(value, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = color)
            Text(label, style = MaterialTheme.typography.labelSmall, color = Color(0xFF64748B))
        }
    }
}

@Composable
private fun VendorVehicleCard(vehicle: VendorVehicleItem) {
    val capacity = vehicle.seatingCapacity.coerceAtLeast(1)
    val loadFraction = (vehicle.totalAssignedStudents.toFloat() / capacity.toFloat()).coerceIn(0f, 1f)
    val isLive = vehicle.activeTrip != null

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = Color.White,
        border = BorderStroke(1.dp, if (isLive) Color(0xFF0F766E) else Color(0xFFE2E8F0)),
        shadowElevation = 1.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(
                    color = if (vehicle.category == "PRIVATE_VAN") VendorAccentSoft else Color(0xFFE0F2FE),
                    shape = RoundedCornerShape(8.dp),
                ) {
                    Text(
                        if (vehicle.category == "PRIVATE_VAN") "VAN" else "BUS",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (vehicle.category == "PRIVATE_VAN") VendorAccent else Color(0xFF0369A1),
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                    )
                }
                Spacer(Modifier.width(8.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(vehicle.registrationNumber, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    Text("${vehicle.model} · ${vehicle.seatingCapacity} seats", style = MaterialTheme.typography.labelSmall, color = Color(0xFF64748B))
                }
                Surface(
                    color = if (isLive) Color(0xFFDCFCE7) else Color(0xFFF1F5F9),
                    shape = RoundedCornerShape(999.dp),
                ) {
                    Text(
                        if (isLive) "● ON TRIP" else vehicle.availabilityStatus,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (isLive) Color(0xFF166534) else Color(0xFF475569),
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                    )
                }
            }

            Spacer(Modifier.height(10.dp))
            Text(
                "Driver: ${vehicle.driverName ?: "Unassigned"}" +
                    if (!vehicle.driverPhone.isNullOrBlank()) " (${vehicle.driverPhone})" else "",
                style = MaterialTheme.typography.bodySmall,
                color = Color(0xFF334155),
            )

            Spacer(Modifier.height(10.dp))
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(
                    "Students Assigned: ${vehicle.totalAssignedStudents} / ${vehicle.seatingCapacity}",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    "Carrying Now: ${vehicle.onboardNowCount}",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Bold,
                    color = if (vehicle.onboardNowCount > 0) Color(0xFF15803D) else Color(0xFF64748B),
                )
            }
            Spacer(Modifier.height(6.dp))
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(8.dp)
                    .clip(RoundedCornerShape(999.dp))
                    .background(Color(0xFFE2E8F0)),
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(loadFraction)
                        .height(8.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(VendorAccent),
                )
            }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Morning: ${vehicle.morningAssignedCount}", style = MaterialTheme.typography.labelSmall, color = Color(0xFF475569))
                Text("Afternoon: ${vehicle.afternoonAssignedCount}", style = MaterialTheme.typography.labelSmall, color = Color(0xFF475569))
            }

            vehicle.activeTrip?.let { trip ->
                Spacer(Modifier.height(10.dp))
                Surface(color = Color(0xFFF0FDF4), shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(10.dp)) {
                        Text(trip.routeName, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = Color(0xFF166534))
                        Spacer(Modifier.height(4.dp))
                        Text(
                            "Onboard: ${trip.onboardCount}  ·  Waiting: ${trip.waitingCount}  ·  Dropped: ${trip.droppedCount}",
                            style = MaterialTheme.typography.labelSmall,
                            color = Color(0xFF15803D),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun VendorDriversTab(
    drivers: List<VendorDriverItem>,
    onAssignVehicle: (VendorDriverItem) -> Unit,
) {
    LazyColumn(
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 92.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Text(
                "Drivers Under You (${drivers.size})",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
            )
        }
        items(drivers, key = { it.id }) { driver ->
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = Color.White,
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(driver.fullName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                            Text("${driver.mobileNumber} · ${driver.email}", style = MaterialTheme.typography.labelSmall, color = Color(0xFF64748B))
                        }
                        Surface(
                            color = if (driver.activeRouteName != null) Color(0xFFDCFCE7) else Color(0xFFF1F5F9),
                            shape = RoundedCornerShape(999.dp),
                        ) {
                            Text(
                                if (driver.activeRouteName != null) "ON TRIP" else driver.employmentStatus,
                                style = MaterialTheme.typography.labelSmall,
                                color = if (driver.activeRouteName != null) Color(0xFF166534) else Color(0xFF475569),
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            )
                        }
                    }

                    Spacer(Modifier.height(10.dp))
                    Text(
                        "Vehicle: ${driver.vehicleReg ?: "Unassigned"}" +
                            if (!driver.vehicleModel.isNullOrBlank()) " (${driver.vehicleModel})" else "",
                        style = MaterialTheme.typography.bodySmall,
                        fontWeight = FontWeight.Medium,
                    )
                    Text(
                        "License: ${driver.licenseNumber}",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color(0xFF64748B),
                    )
                    Spacer(Modifier.height(8.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Surface(color = Color(0xFFDCFCE7), shape = RoundedCornerShape(8.dp)) {
                                Text(
                                    "Carrying: ${driver.carryingNowCount}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color(0xFF166534),
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                )
                            }
                            Surface(color = VendorAccentSoft, shape = RoundedCornerShape(8.dp)) {
                                Text(
                                    "Assigned: ${driver.assignedStudentCount}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = VendorAccent,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                )
                            }
                        }
                        OutlinedButton(onClick = { onAssignVehicle(driver) }) {
                            Text("Assign Van", style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun VendorAlertsTab(
    emergencies: List<ManagedEmergencyItem>,
    onResolve: (String) -> Unit,
) {
    if (emergencies.isEmpty()) {
        Box(modifier = Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
            Text("No emergency alerts logged for your fleet.", color = Color(0xFF64748B))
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

@Composable
private fun AddDriverDialog(
    vehicles: List<VendorVehicleItem>,
    onDismiss: () -> Unit,
    onSubmit: (AddVendorDriverRequest) -> Unit,
) {
    var fullName by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("Password@123") }
    var license by remember { mutableStateOf("") }
    var selectedVehicleId by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add Driver Under Your Fleet", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = fullName, onValueChange = { fullName = it }, label = { Text("Driver Full Name") }, singleLine = true)
                OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Login Email") }, singleLine = true)
                OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Mobile Number") }, singleLine = true)
                OutlinedTextField(value = license, onValueChange = { license = it }, label = { Text("License Number") }, singleLine = true)
                OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("Initial Password") }, singleLine = true)
                Text("Assign Van/Bus (Optional)", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                vehicles.forEach { v ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        RadioButton(selected = selectedVehicleId == v.id, onClick = { selectedVehicleId = v.id })
                        Text("${v.registrationNumber} (${v.category.replace('_', ' ')})", style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    onSubmit(
                        AddVendorDriverRequest(
                            fullName = fullName,
                            email = email,
                            phone = phone,
                            password = password,
                            licenseNumber = license,
                            assignedVehicleId = selectedVehicleId,
                        ),
                    )
                },
                enabled = fullName.isNotBlank() && email.isNotBlank() && phone.isNotBlank(),
            ) { Text("Create Driver") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        },
    )
}

@Composable
private fun AssignVehicleDialog(
    driver: VendorDriverItem,
    vehicles: List<VendorVehicleItem>,
    onDismiss: () -> Unit,
    onSelect: (String?) -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Assign Vehicle · ${driver.fullName}", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Select a van or bus for this driver:", style = MaterialTheme.typography.bodySmall, color = Color(0xFF475569))
                vehicles.forEach { v ->
                    OutlinedButton(
                        onClick = { onSelect(v.id) },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            "${v.registrationNumber} · ${v.category.replace('_', ' ')} (${v.totalAssignedStudents}/${v.seatingCapacity} students)",
                            style = MaterialTheme.typography.labelSmall,
                        )
                    }
                }
                TextButton(onClick = { onSelect(null) }, modifier = Modifier.fillMaxWidth()) {
                    Text("Unassign Vehicle", color = Color(0xFFDC2626))
                }
            }
        },
        confirmButton = {},
        dismissButton = { TextButton(onClick = onDismiss) { Text("Close") } },
    )
}
