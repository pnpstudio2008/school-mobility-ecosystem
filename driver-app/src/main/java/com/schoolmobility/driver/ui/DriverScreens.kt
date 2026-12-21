package com.schoolmobility.driver.ui

import android.graphics.Color
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color as ComposeColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.schoolmobility.core.model.RouteSummary
import com.schoolmobility.core.model.TripHydrationResponse
import com.schoolmobility.core.model.TripStudent
import org.osmdroid.config.Configuration
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polygon
import org.osmdroid.views.overlay.Polyline

@Composable
fun DriverAppRoot(
    vm: DriverViewModel,
    onSwitchRole: (() -> Unit)? = null,
) {
    val state by vm.state.collectAsState()

    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = ComposeColor(0xFF0F766E),
            secondary = ComposeColor(0xFF0369A1),
            background = ComposeColor(0xFFF8FAFC),
        ),
    ) {
        Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            if (!state.isLoggedIn) {
                DriverLoginScreen(state = state, vm = vm, onSwitchRole = onSwitchRole)
            } else if (state.activeTripData != null) {
                ActiveRouteScreen(state = state, tripData = state.activeTripData!!, vm = vm)
            } else {
                DriverHomeScreen(state = state, vm = vm)
            }
        }
    }
}

@Composable
fun DriverLoginScreen(
    state: DriverUiState,
    vm: DriverViewModel,
    onSwitchRole: (() -> Unit)? = null,
) {
    var identifier by remember { mutableStateOf("driver1@safewheels.in") }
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
                Icon(
                    imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                    contentDescription = "Change user type",
                    modifier = Modifier.size(18.dp),
                )
                Spacer(Modifier.width(6.dp))
                Text("Change User Type")
            }
            Spacer(Modifier.height(8.dp))
        }

        Surface(
            color = ComposeColor(0xFF0F766E),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(20.dp)) {
                Text(
                    "School Mobility · Driver",
                    style = MaterialTheme.typography.headlineSmall,
                    color = ComposeColor.White,
                    fontWeight = FontWeight.Bold,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    "Simple, fast, safety-first route execution",
                    style = MaterialTheme.typography.bodySmall,
                    color = ComposeColor(0xFFCCFBF1),
                )
                Spacer(Modifier.height(8.dp))
                Text(
                    if (state.isSupabaseMode) "● Backend: Supabase Cloud (HTTPS)" else "● Backend: Local Server (${state.baseUrl})",
                    style = MaterialTheme.typography.labelSmall,
                    color = ComposeColor(0xFF99F6E4),
                )
            }
        }

        Spacer(Modifier.height(20.dp))

        OutlinedTextField(
            value = identifier,
            onValueChange = { identifier = it },
            label = { Text("Driver Email or Phone") },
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
                label = { Text("Supabase Project URL (https://<ref>.supabase.co)") },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
            )
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = sbKey,
                onValueChange = { sbKey = it },
                label = { Text("Supabase Anon / Publishable Key") },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
            )
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Button(
                    onClick = { vm.configureSupabase(sbUrl, sbKey) },
                    modifier = Modifier.weight(1f),
                ) {
                    Text("Use Supabase", style = MaterialTheme.typography.labelSmall)
                }
                OutlinedButton(
                    onClick = { vm.updateBaseUrl(serverUrl) },
                    modifier = Modifier.weight(1f),
                ) {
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
                label = { Text("Local Backend URL (Emulator: http://10.0.2.2:3000/)") },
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
            Spacer(Modifier.height(8.dp))
            Text(err, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        }

        Spacer(Modifier.height(12.dp))
        Button(
            onClick = { vm.login(identifier, password) },
            enabled = !state.loading,
            modifier = Modifier
                .fillMaxWidth()
                .height(50.dp),
            shape = RoundedCornerShape(12.dp),
        ) {
            Text(if (state.loading) "Signing in..." else "Sign In", fontWeight = FontWeight.Bold)
        }

        Spacer(Modifier.height(20.dp))
        Text("Quick Demo Driver Sign-In", style = MaterialTheme.typography.labelMedium, color = ComposeColor.Gray)
        Spacer(Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(
                onClick = {
                    identifier = "driver1@safewheels.in"
                    password = "Password@123"
                    vm.login(identifier, password)
                },
                modifier = Modifier.weight(1f),
            ) {
                Text("Rameshbhai\nBus #4410", style = MaterialTheme.typography.labelSmall)
            }
            OutlinedButton(
                onClick = {
                    identifier = "driver2@safewheels.in"
                    password = "Password@123"
                    vm.login(identifier, password)
                },
                modifier = Modifier.weight(1f),
            ) {
                Text("Mahesh\nVan #8821", style = MaterialTheme.typography.labelSmall)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DriverHomeScreen(state: DriverUiState, vm: DriverViewModel) {
    val dash = state.dashboard
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Driver Operations", fontWeight = FontWeight.Bold) },
                actions = {
                    IconButton(onClick = { vm.refreshDashboard() }) {
                        Icon(Icons.Default.Refresh, contentDescription = "Refresh")
                    }
                    IconButton(onClick = { vm.logout() }) {
                        Icon(Icons.Default.Logout, contentDescription = "Sign out")
                    }
                },
            )
        },
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            state.statusBanner?.let { banner ->
                item {
                    Card(colors = CardDefaults.cardColors(containerColor = ComposeColor(0xFFECFDF5))) {
                        Text(
                            banner,
                            modifier = Modifier.padding(12.dp),
                            color = ComposeColor(0xFF065F46),
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }
            }

            state.error?.let { err ->
                item {
                    Card(colors = CardDefaults.cardColors(containerColor = ComposeColor(0xFFFEF2F2))) {
                        Text(err, modifier = Modifier.padding(12.dp), color = ComposeColor(0xFF991B1B))
                    }
                }
            }

            if (dash != null) {
                item {
                    Card(shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(dash.driver.fullName, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                            Text("${dash.driver.schoolName} · License: ${dash.driver.licenseNumber}", style = MaterialTheme.typography.bodySmall)
                            HorizontalDivider(modifier = Modifier.padding(vertical = 6.dp))
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                                Column {
                                    Text("Assigned Vehicle", style = MaterialTheme.typography.labelSmall, color = ComposeColor.Gray)
                                    Text(
                                        "${dash.driver.registrationNumber ?: "Unassigned"} · ${dash.driver.vehicleModel ?: ""}",
                                        fontWeight = FontWeight.Bold,
                                    )
                                }
                                AssistChip(onClick = {}, label = { Text(dash.driver.availabilityStatus ?: "AVAILABLE") })
                            }
                        }
                    }
                }

                item {
                    Text("Today's Assigned Routes", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                }

                items(dash.routes) { route ->
                    RouteScheduleCard(route = route, loading = state.loading, onStart = { vm.startOrResumeRoute(route) })
                }
            } else if (state.loading) {
                item {
                    Box(modifier = Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator()
                    }
                }
            }
        }
    }
}

@Composable
fun RouteScheduleCard(route: RouteSummary, loading: Boolean, onStart: () -> Unit) {
    val isMorning = route.direction == "MORNING"
    val todayStatus = route.todayTrip?.status ?: "SCHEDULED"

    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = ComposeColor.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                AssistChip(
                    onClick = {},
                    label = { Text(if (isMorning) "MORNING · HOME → SCHOOL" else "AFTERNOON · SCHOOL → HOME") },
                )
                AssistChip(onClick = {}, label = { Text(todayStatus) })
            }
            Text(route.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Text("${route.startingPoint} → ${route.destination}", style = MaterialTheme.typography.bodySmall, color = ComposeColor.DarkGray)
            Text(
                "Start: ${route.scheduledStartTime} · Assigned Students: ${route.assignedStudentCount ?: 0}",
                style = MaterialTheme.typography.bodySmall,
                color = ComposeColor.Gray,
            )
            Button(
                onClick = onStart,
                enabled = !loading,
                modifier = Modifier.fillMaxWidth().height(48.dp),
                shape = RoundedCornerShape(12.dp),
            ) {
                Icon(Icons.Default.PlayArrow, contentDescription = null)
                Spacer(Modifier.width(6.dp))
                Text(
                    if (todayStatus == "IN_PROGRESS") "RESUME ACTIVE ROUTE"
                    else if (isMorning) "START ROUTE"
                    else "START AFTERNOON ROUTE",
                    fontWeight = FontWeight.Bold,
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ActiveRouteScreen(
    state: DriverUiState,
    tripData: TripHydrationResponse,
    vm: DriverViewModel,
) {
    var showEmergencyDialog by remember { mutableStateOf(false) }
    val isMorning = tripData.trip.direction == "MORNING"

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(tripData.trip.routeName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        Text(
                            "${tripData.trip.registrationNumber} · ${if (isMorning) "HOME → SCHOOL" else "SCHOOL → HOME"}",
                            style = MaterialTheme.typography.labelSmall,
                        )
                    }
                },
                actions = {
                    IconButton(onClick = { showEmergencyDialog = true }) {
                        Icon(Icons.Default.Warning, contentDescription = "Report Emergency", tint = ComposeColor(0xFFDC2626))
                    }
                },
            )
        },
        bottomBar = {
            Surface(tonalElevation = 4.dp, shadowElevation = 8.dp) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(12.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    OutlinedButton(
                        onClick = { vm.stepToNextStopDemo() },
                        modifier = Modifier.weight(1f).height(48.dp),
                    ) {
                        Icon(Icons.Default.NearMe, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Approach Stop", style = MaterialTheme.typography.labelSmall)
                    }
                    Button(
                        onClick = { vm.completeTrip() },
                        enabled = !state.loading,
                        colors = ButtonDefaults.buttonColors(containerColor = ComposeColor(0xFF0F766E)),
                        modifier = Modifier.weight(1f).height(48.dp),
                    ) {
                        Text("Complete Route", fontWeight = FontWeight.Bold)
                    }
                }
            }
        },
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize(),
            contentPadding = PaddingValues(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            // Telemetry & Demo Controls Banner
            item {
                Card(colors = CardDefaults.cardColors(containerColor = ComposeColor(0xFFF0FDF4))) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                Text(
                                    state.nextStop?.stopName?.let { "Next: $it (${state.nextStop.distanceMeters}m · ~${state.nextStop.etaMinutes} min)" }
                                        ?: "Destination ETA: ${state.etaToDestinationMin ?: 8} min",
                                    fontWeight = FontWeight.Bold,
                                    style = MaterialTheme.typography.bodySmall,
                                )
                                Text(
                                    "GPS Accuracy: ${state.accuracyM.toInt()}m · Speed: ${state.speedKmh.toInt()} km/h",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = ComposeColor.DarkGray,
                                )
                            }
                            FilterChip(
                                selected = state.isSimulating,
                                onClick = { vm.toggleRouteAutoSimulator() },
                                label = { Text(if (state.isSimulating) "Stop Auto-Drive" else "Auto-Drive") },
                            )
                        }
                        if (state.offlineQueueCount > 0) {
                            Button(
                                onClick = { vm.flushOfflineQueue(tripData.trip.id) },
                                colors = ButtonDefaults.buttonColors(containerColor = ComposeColor(0xFFD97706)),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text("Sync ${state.offlineQueueCount} Offline Event(s)")
                            }
                        }
                        if (state.routeDeviation) {
                            Text("⚠ Route Deviation Alert Active", color = ComposeColor(0xFFDC2626), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }

            state.statusBanner?.let { msg ->
                item {
                    Card(colors = CardDefaults.cardColors(containerColor = ComposeColor(0xFFE0F2FE))) {
                        Text(msg, modifier = Modifier.padding(10.dp), style = MaterialTheme.typography.bodySmall, color = ComposeColor(0xFF075985))
                    }
                }
            }

            state.error?.let { err ->
                item {
                    Card(colors = CardDefaults.cardColors(containerColor = ComposeColor(0xFFFEF2F2))) {
                        Text(err, modifier = Modifier.padding(10.dp), style = MaterialTheme.typography.bodySmall, color = ComposeColor(0xFF991B1B))
                    }
                }
            }

            // OpenStreetMap Route & Geofence Map
            item {
                DriverOsmMap(
                    tripData = tripData,
                    vehicleLat = state.currentLat ?: tripData.trip.startLat,
                    vehicleLng = state.currentLng ?: tripData.trip.startLng,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(250.dp)
                        .clip(RoundedCornerShape(16.dp)),
                )
            }

            // Manual Student List Fallback (Section 6.6)
            item {
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text("Assigned Students (${tripData.students.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Text("Tap student for manual action", style = MaterialTheme.typography.labelSmall, color = ComposeColor.Gray)
                }
            }

            items(tripData.students) { student ->
                StudentTripCard(student = student, direction = tripData.trip.direction) {
                    vm.openManualStudentPopup(student)
                }
            }
        }
    }

    // Student Arrival / Manual Confirmation Popup (Section 6.5 / 6.7 / 6.8 / 6.9)
    state.activePopupStudent?.let { st ->
        StudentConfirmationDialog(
            student = st,
            direction = tripData.trip.direction,
            source = state.activePopupSource,
            onAction = { evt -> vm.confirmStudentStatus(st, evt) },
            onDismiss = { vm.dismissPopup() },
        )
    }

    // Unresolved Student Exception Workflow (Section 6.10)
    state.unresolvedWarning?.let { list ->
        UnresolvedExceptionDialog(
            unresolvedStudents = list,
            onDismiss = { vm.dismissUnresolvedDialog() },
            onConfirmException = { reason -> vm.completeTrip(forceException = true, reason = reason) },
        )
    }

    if (showEmergencyDialog) {
        EmergencyReportDialog(
            onDismiss = { showEmergencyDialog = false },
            onSubmit = { type, desc ->
                showEmergencyDialog = false
                vm.reportEmergency(type, desc)
            },
        )
    }
}

@Composable
fun DriverOsmMap(
    tripData: TripHydrationResponse,
    vehicleLat: Double,
    vehicleLng: Double,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    LaunchedEffect(Unit) {
        Configuration.getInstance().userAgentValue = context.packageName
    }

    AndroidView(
        modifier = modifier,
        factory = { ctx ->
            MapView(ctx).apply {
                setTileSource(TileSourceFactory.MAPNIK)
                setMultiTouchControls(true)
                controller.setZoom(14.5)
            }
        },
        update = { map ->
            map.overlays.clear()

            val routePts = buildList {
                add(GeoPoint(tripData.trip.startLat, tripData.trip.startLng))
                tripData.stops.forEach { add(GeoPoint(it.latitude, it.longitude)) }
                add(GeoPoint(tripData.trip.destLat, tripData.trip.destLng))
            }

            val line = Polyline().apply {
                setPoints(routePts)
                outlinePaint.color = Color.parseColor("#0284C7")
                outlinePaint.strokeWidth = 8f
            }
            map.overlays.add(line)

            // Draw stop geofence circles (50-100m) + markers
            tripData.stops.forEach { stop ->
                val center = GeoPoint(stop.latitude, stop.longitude)
                val circle = Polygon().apply {
                    points = Polygon.pointsAsCircle(center, (stop.geofenceRadiusM).toDouble())
                    fillPaint.color = Color.argb(40, 15, 118, 110)
                    outlinePaint.color = Color.parseColor("#0F766E")
                    outlinePaint.strokeWidth = 3f
                }
                map.overlays.add(circle)

                val marker = Marker(map).apply {
                    position = center
                    title = "#${stop.stopOrder} ${stop.stopName}"
                    snippet = "Radius: ${stop.geofenceRadiusM}m · ETA ${stop.expectedArrivalTime}"
                    setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM)
                }
                map.overlays.add(marker)
            }

            // Vehicle Marker
            val busPos = GeoPoint(vehicleLat, vehicleLng)
            val busMarker = Marker(map).apply {
                position = busPos
                title = "Vehicle ${tripData.trip.registrationNumber}"
                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
            }
            map.overlays.add(busMarker)
            map.controller.animateTo(busPos)
            map.invalidate()
        },
    )
}

@Composable
fun StudentTripCard(student: TripStudent, direction: String, onClick: () -> Unit) {
    val badgeColor = when (student.currentStatus) {
        "PICKED_UP", "PICKED_FROM_SCHOOL" -> ComposeColor(0xFF0284C7)
        "DROPPED_AT_SCHOOL", "DROPPED_AT_HOME" -> ComposeColor(0xFF059669)
        "NOT_COMING" -> ComposeColor(0xFFEA580C)
        "SELF" -> ComposeColor(0xFF7C3AED)
        "EXCEPTION" -> ComposeColor(0xFFDC2626)
        else -> ComposeColor(0xFF64748B)
    }

    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = ComposeColor.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() },
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(44.dp)
                    .clip(CircleShape)
                    .background(ComposeColor(0xFFCCFBF1)),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    student.fullName.take(2).uppercase(),
                    fontWeight = FontWeight.Bold,
                    color = ComposeColor(0xFF0F766E),
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(student.fullName, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
                Text(
                    "${student.className}-${student.section} · ${student.stopName ?: if (direction == "MORNING") student.pickupAddress else student.dropAddress}",
                    style = MaterialTheme.typography.bodySmall,
                    color = ComposeColor.Gray,
                )
            }
            Surface(color = badgeColor.copy(alpha = 0.14f), shape = RoundedCornerShape(999.dp)) {
                Text(
                    student.currentStatus.replace('_', ' '),
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                    color = badgeColor,
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Bold,
                )
            }
        }
    }
}

@Composable
fun StudentConfirmationDialog(
    student: TripStudent,
    direction: String,
    source: String,
    onAction: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    val isMorning = direction == "MORNING"
    val isAlreadyOnboard =
        student.currentStatus == "PICKED_UP" || student.currentStatus == "PICKED_FROM_SCHOOL"

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Column {
                Text(
                    if (source == "GEOFENCE_AUTO") "Stop Arrival Detected (Geofence)" else "Student Verification",
                    style = MaterialTheme.typography.labelMedium,
                    color = ComposeColor(0xFF0F766E),
                )
                Text(student.fullName, fontWeight = FontWeight.Bold)
            }
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Class ${student.className}-${student.section} · ${student.admissionNumber}")
                Text("Stop: ${student.stopName ?: student.pickupAddress}", style = MaterialTheme.typography.bodySmall)
                Text("Current Status: ${student.currentStatus}", style = MaterialTheme.typography.labelMedium)
                Spacer(Modifier.height(6.dp))

                if (isMorning) {
                    if (!isAlreadyOnboard) {
                        Button(
                            onClick = { onAction("PICKED_UP") },
                            colors = ButtonDefaults.buttonColors(containerColor = ComposeColor(0xFF0284C7)),
                            modifier = Modifier.fillMaxWidth().height(48.dp),
                        ) {
                            Text("OPTION 1: PICKED UP", fontWeight = FontWeight.Bold)
                        }
                        OutlinedButton(
                            onClick = { onAction("NOT_COMING") },
                            modifier = Modifier.fillMaxWidth().height(46.dp),
                        ) {
                            Text("OPTION 2: NOT COMING TODAY")
                        }
                        OutlinedButton(
                            onClick = { onAction("SELF") },
                            modifier = Modifier.fillMaxWidth().height(46.dp),
                        ) {
                            Text("OPTION 3: COMING WITH PARENT (SELF)")
                        }
                    } else {
                        Button(
                            onClick = { onAction("DROPPED_AT_SCHOOL") },
                            colors = ButtonDefaults.buttonColors(containerColor = ComposeColor(0xFF059669)),
                            modifier = Modifier.fillMaxWidth().height(48.dp),
                        ) {
                            Text("CONFIRM SCHOOL DROP", fontWeight = FontWeight.Bold)
                        }
                    }
                } else {
                    if (!isAlreadyOnboard) {
                        Button(
                            onClick = { onAction("PICKED_FROM_SCHOOL") },
                            colors = ButtonDefaults.buttonColors(containerColor = ComposeColor(0xFF0284C7)),
                            modifier = Modifier.fillMaxWidth().height(48.dp),
                        ) {
                            Text("PICKED UP FROM SCHOOL", fontWeight = FontWeight.Bold)
                        }
                        OutlinedButton(
                            onClick = { onAction("NOT_COMING") },
                            modifier = Modifier.fillMaxWidth().height(44.dp),
                        ) {
                            Text("NOT USING AFTERNOON BUS")
                        }
                        OutlinedButton(
                            onClick = { onAction("SELF") },
                            modifier = Modifier.fillMaxWidth().height(44.dp),
                        ) {
                            Text("GOING WITH PARENT (SELF)")
                        }
                    } else {
                        Button(
                            onClick = { onAction("DROPPED_AT_HOME") },
                            colors = ButtonDefaults.buttonColors(containerColor = ComposeColor(0xFF059669)),
                            modifier = Modifier.fillMaxWidth().height(48.dp),
                        ) {
                            Text("CONFIRM HOME DROP", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        },
        confirmButton = {},
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Close") }
        },
    )
}

@Composable
fun UnresolvedExceptionDialog(
    unresolvedStudents: List<TripStudent>,
    onDismiss: () -> Unit,
    onConfirmException: (String) -> Unit,
) {
    var reason by remember { mutableStateOf("Student absent / stayed back at school") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Unresolved Students (${unresolvedStudents.size})", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "All assigned students should be resolved before completing the route. To close with an exception, provide a reason:",
                    style = MaterialTheme.typography.bodySmall,
                )
                unresolvedStudents.forEach { st ->
                    Text("• ${st.fullName} (${st.currentStatus})", style = MaterialTheme.typography.labelMedium)
                }
                OutlinedTextField(
                    value = reason,
                    onValueChange = { reason = it },
                    label = { Text("Exception Reason") },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { onConfirmException(reason) },
                colors = ButtonDefaults.buttonColors(containerColor = ComposeColor(0xFFDC2626)),
            ) {
                Text("Log Exception & End Trip")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Back to Students") }
        },
    )
}

@Composable
fun EmergencyReportDialog(onDismiss: () -> Unit, onSubmit: (String, String) -> Unit) {
    var selectedType by remember { mutableStateOf("VEHICLE_BREAKDOWN") }
    var description by remember { mutableStateOf("Minor mechanical issue reported on route") }
    val types = listOf(
        "VEHICLE_BREAKDOWN",
        "GPS_FAILURE",
        "INTERNET_FAILURE",
        "STUDENT_NOT_AT_STOP",
        "INCORRECT_CONFIRMATION",
        "SOS",
    )

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Report Emergency / Exception", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                types.forEach { t ->
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { selectedType = t },
                    ) {
                        RadioButton(selected = selectedType == t, onClick = { selectedType = t })
                        Text(t.replace('_', ' '), style = MaterialTheme.typography.bodySmall)
                    }
                }
                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it },
                    label = { Text("Details") },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { onSubmit(selectedType, description) },
                colors = ButtonDefaults.buttonColors(containerColor = ComposeColor(0xFFDC2626)),
            ) {
                Text("Send Alert")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        },
    )
}
