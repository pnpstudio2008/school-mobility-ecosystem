package com.schoolmobility.parent.ui

import android.graphics.Color
import androidx.compose.foundation.background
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
import com.schoolmobility.core.model.ParentChildItem
import com.schoolmobility.core.model.TrackingStatusResponse
import org.osmdroid.config.Configuration
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polyline

@Composable
fun ParentAppRoot(
    vm: ParentViewModel,
    onSwitchRole: (() -> Unit)? = null,
) {
    val state by vm.state.collectAsState()

    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = ComposeColor(0xFF0369A1),
            secondary = ComposeColor(0xFF0F766E),
            background = ComposeColor(0xFFF8FAFC),
        ),
    ) {
        Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            if (!state.isLoggedIn) {
                ParentLoginScreen(state = state, vm = vm, onSwitchRole = onSwitchRole)
            } else {
                ParentMainShell(state = state, vm = vm)
            }
        }
    }
}

@Composable
fun ParentLoginScreen(
    state: ParentUiState,
    vm: ParentViewModel,
    onSwitchRole: (() -> Unit)? = null,
) {
    var identifier by remember { mutableStateOf("parent1@schoolmobility.in") }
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
            color = ComposeColor(0xFF0369A1),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(20.dp)) {
                Text(
                    "School Mobility · Parent",
                    style = MaterialTheme.typography.headlineSmall,
                    color = ComposeColor.White,
                    fontWeight = FontWeight.Bold,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    "Safe, real-time visibility for your child's school commute",
                    style = MaterialTheme.typography.bodySmall,
                    color = ComposeColor(0xFFE0F2FE),
                )
                Spacer(Modifier.height(8.dp))
                Text(
                    if (state.isSupabaseMode) "● Backend: Supabase Cloud (HTTPS)" else "● Backend: Local Server (${state.baseUrl})",
                    style = MaterialTheme.typography.labelSmall,
                    color = ComposeColor(0xFFBAE6FD),
                )
            }
        }

        Spacer(Modifier.height(20.dp))

        OutlinedTextField(
            value = identifier,
            onValueChange = { identifier = it },
            label = { Text("Guardian Email or Phone") },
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
            modifier = Modifier.fillMaxWidth().height(50.dp),
            shape = RoundedCornerShape(12.dp),
        ) {
            Text(if (state.loading) "Signing in..." else "Sign In", fontWeight = FontWeight.Bold)
        }

        Spacer(Modifier.height(20.dp))
        Text("Quick Demo Guardian Sign-In", style = MaterialTheme.typography.labelMedium, color = ComposeColor.Gray)
        Spacer(Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(
                onClick = {
                    identifier = "parent1@schoolmobility.in"
                    password = "Password@123"
                    vm.login(identifier, password)
                },
                modifier = Modifier.weight(1f),
            ) {
                Text("Ananya\n(Aarav & Diya)", style = MaterialTheme.typography.labelSmall)
            }
            OutlinedButton(
                onClick = {
                    identifier = "parent2@schoolmobility.in"
                    password = "Password@123"
                    vm.login(identifier, password)
                },
                modifier = Modifier.weight(1f),
            ) {
                Text("Vikram\n(Kabir)", style = MaterialTheme.typography.labelSmall)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ParentMainShell(state: ParentUiState, vm: ParentViewModel) {
    var tab by remember { mutableIntStateOf(0) }
    val unreadCount = state.notifications.count { it.readAt == null }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("Parent Portal", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                        Text(
                            "${state.guardian?.fullName ?: "Guardian"} · ${if (state.wsConnected) "Live" else "Syncing"}",
                            style = MaterialTheme.typography.labelSmall,
                            color = ComposeColor.Gray,
                        )
                    }
                },
                actions = {
                    IconButton(onClick = { vm.refreshAll() }) {
                        Icon(Icons.Default.Refresh, contentDescription = "Refresh")
                    }
                    IconButton(onClick = { vm.logout() }) {
                        Icon(Icons.Default.Logout, contentDescription = "Sign out")
                    }
                },
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = tab == 0,
                    onClick = { tab = 0 },
                    icon = { Icon(Icons.Default.Home, contentDescription = null) },
                    label = { Text("Children") },
                )
                NavigationBarItem(
                    selected = tab == 1,
                    onClick = { tab = 1 },
                    icon = { Icon(Icons.Default.LocationOn, contentDescription = null) },
                    label = { Text("Live Track") },
                )
                NavigationBarItem(
                    selected = tab == 2,
                    onClick = { tab = 2 },
                    icon = { Icon(Icons.Default.History, contentDescription = null) },
                    label = { Text("History") },
                )
                NavigationBarItem(
                    selected = tab == 3,
                    onClick = { tab = 3 },
                    icon = {
                        BadgedBox(badge = { if (unreadCount > 0) Badge { Text("$unreadCount") } }) {
                            Icon(Icons.Default.Notifications, contentDescription = null)
                        }
                    },
                    label = { Text("Alerts") },
                )
            }
        },
    ) { padding ->
        Box(modifier = Modifier.padding(padding).fillMaxSize()) {
            when (tab) {
                0 -> ChildrenDashboardTab(
                    state = state,
                    onTrackClick = { child ->
                        vm.selectChild(child)
                        tab = 1
                    },
                )
                1 -> LiveTrackingTab(state = state, vm = vm)
                2 -> JourneyHistoryTab(state = state)
                3 -> NotificationsTab(state = state, onRead = { vm.markNotificationRead(it) })
            }
        }
    }
}

@Composable
fun ChildrenDashboardTab(state: ParentUiState, onTrackClick: (ParentChildItem) -> Unit) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        state.error?.let { err ->
            item {
                Card(colors = CardDefaults.cardColors(containerColor = ComposeColor(0xFFFEF2F2))) {
                    Text(err, modifier = Modifier.padding(12.dp), color = ComposeColor(0xFF991B1B))
                }
            }
        }

        state.guardian?.let { g ->
            item {
                Card(shape = RoundedCornerShape(16.dp), colors = CardDefaults.cardColors(containerColor = ComposeColor(0xFFE0F2FE))) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(g.fullName, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                        Text("${g.schoolName} · ${g.relationship}", style = MaterialTheme.typography.bodySmall)
                        Text(g.address, style = MaterialTheme.typography.labelSmall, color = ComposeColor.DarkGray)
                    }
                }
            }
        }

        items(state.children) { child ->
            val activeTrip = listOfNotNull(child.afternoonTrip, child.morningTrip)
                .firstOrNull { it.parentTrackingActive || it.tripStatus == "IN_PROGRESS" }
                ?: child.afternoonTrip
                ?: child.morningTrip
            val currentStatus = activeTrip?.currentStatus ?: "SCHEDULED"
            val canLiveTrack = child.activeTrackingTripId != null

            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = ComposeColor.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Box(
                            modifier = Modifier
                                .size(46.dp)
                                .clip(CircleShape)
                                .background(ComposeColor(0xFFE0F2FE)),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(child.fullName.take(2).uppercase(), fontWeight = FontWeight.Bold, color = ComposeColor(0xFF0369A1))
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(child.fullName, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                            Text("${child.className}-${child.section} · ${child.admissionNumber}", style = MaterialTheme.typography.bodySmall, color = ComposeColor.Gray)
                        }
                        AssistChip(onClick = {}, label = { Text(currentStatus.replace('_', ' ')) })
                    }

                    HorizontalDivider()

                    Text("Morning Route: ${child.morningRouteName ?: "Not Assigned"}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold)
                    Text(
                        "Vehicle: ${child.morningVehicleReg ?: "—"} · Driver: ${child.morningDriverName ?: "—"} (${child.morningDriverPhone ?: ""})",
                        style = MaterialTheme.typography.labelSmall,
                        color = ComposeColor.DarkGray,
                    )
                    Text("Afternoon Route: ${child.afternoonRouteName ?: "Not Assigned"}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold)

                    Button(
                        onClick = { onTrackClick(child) },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (canLiveTrack) ComposeColor(0xFF059669) else ComposeColor(0xFF0369A1),
                        ),
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp),
                    ) {
                        Icon(Icons.Default.LocationOn, contentDescription = null)
                        Spacer(Modifier.width(6.dp))
                        Text(if (canLiveTrack) "LIVE TRACK BUS NOW" else "View Journey Status")
                    }
                }
            }
        }
    }
}

@Composable
fun LiveTrackingTab(state: ParentUiState, vm: ParentViewModel) {
    val selectedChild = state.children.find { it.id == state.selectedChildId } ?: state.children.firstOrNull()
    val tracking = state.tracking

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (state.children.size > 1) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                state.children.forEach { ch ->
                    FilterChip(
                        selected = ch.id == selectedChild?.id,
                        onClick = { vm.selectChild(ch) },
                        label = { Text(ch.fullName) },
                    )
                }
            }
        }

        if (selectedChild == null) {
            Text("No linked children found.", color = ComposeColor.Gray)
            return@Column
        }

        if (tracking == null) {
            Card(shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Scheduled Commute Info", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                    Text("${selectedChild.fullName} · ${selectedChild.morningRouteName ?: "Route pending"}")
                    Text("Stop: ${selectedChild.morningStopName ?: selectedChild.pickupAddress} (ETA ${selectedChild.morningExpectedTime ?: "07:22"})")
                    Text("Privacy Notice: Live GPS vehicle tracking activates only after your child is confirmed onboard.", style = MaterialTheme.typography.bodySmall, color = ComposeColor(0xFF0369A1))
                }
            }
            return@Column
        }

        if (!tracking.trackingActive || tracking.vehicleLocation == null) {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = ComposeColor(0xFFF1F5F9)),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Default.Lock, contentDescription = null, tint = ComposeColor(0xFF0369A1))
                    Text("Onboard Tracking Not Active", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                    Text(tracking.message ?: "Live tracking is active only during your child's onboard journey.", style = MaterialTheme.typography.bodySmall)
                    Text("Route: ${tracking.routeName} (${tracking.status})", style = MaterialTheme.typography.bodySmall)
                    tracking.vehicle?.let {
                        Text("Assigned Vehicle: ${it.registrationNumber} · Driver: ${tracking.driver?.fullName ?: "—"}", style = MaterialTheme.typography.labelMedium)
                    }
                }
            }
        } else {
            val loc = tracking.vehicleLocation!!
            Card(colors = CardDefaults.cardColors(containerColor = ComposeColor(0xFFECFDF5)), modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("● LIVE ONBOARD TRACKING ACTIVE", fontWeight = FontWeight.Bold, color = ComposeColor(0xFF065F46))
                    Text("${tracking.routeName} · Vehicle ${tracking.vehicle?.registrationNumber ?: ""}", style = MaterialTheme.typography.bodySmall)
                    Text(
                        "ETA: ~${tracking.etaMinutes ?: 6} min · Speed: ${(loc.speedKmh ?: 0.0).toInt()} km/h",
                        style = MaterialTheme.typography.labelMedium,
                    )
                    Text("Last update: ${tracking.lastLocationAt ?: "Just now"}", style = MaterialTheme.typography.labelSmall, color = ComposeColor.DarkGray)
                }
            }

            ParentOsmMap(
                tracking = tracking,
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
                    .clip(RoundedCornerShape(16.dp)),
            )
        }
    }
}

@Composable
fun ParentOsmMap(tracking: TrackingStatusResponse, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    LaunchedEffect(Unit) {
        Configuration.getInstance().userAgentValue = context.packageName
    }
    val loc = tracking.vehicleLocation ?: return

    AndroidView(
        modifier = modifier,
        factory = { ctx ->
            MapView(ctx).apply {
                setTileSource(TileSourceFactory.MAPNIK)
                setMultiTouchControls(true)
                controller.setZoom(15.0)
            }
        },
        update = { map ->
            map.overlays.clear()

            tracking.route?.let { r ->
                val line = Polyline().apply {
                    setPoints(listOf(GeoPoint(r.startLat, r.startLng), GeoPoint(r.destLat, r.destLng)))
                    outlinePaint.color = Color.parseColor("#0369A1")
                    outlinePaint.strokeWidth = 7f
                }
                map.overlays.add(line)
            }

            val busPt = GeoPoint(loc.latitude, loc.longitude)
            val marker = Marker(map).apply {
                position = busPt
                title = "School Vehicle ${tracking.vehicle?.registrationNumber ?: ""}"
                snippet = "ETA ~${tracking.etaMinutes ?: 5} min"
                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
            }
            map.overlays.add(marker)
            map.controller.animateTo(busPt)
            map.invalidate()
        },
    )
}

@Composable
fun JourneyHistoryTab(state: ParentUiState) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Text("Daily Journey Records", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        }
        if (state.history.isEmpty()) {
            item { Text("No journey records yet.", color = ComposeColor.Gray) }
        }
        items(state.history) { row ->
            Card(shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = ComposeColor.White), modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text(row.studentName, fontWeight = FontWeight.Bold)
                        Text(row.journeyDate, style = MaterialTheme.typography.labelMedium, color = ComposeColor(0xFF0369A1))
                    }
                    Text("Morning (${row.morningStatus ?: "—"}): Pickup ${formatTime(row.morningPickupTime)} → School ${formatTime(row.schoolArrivalTime)}", style = MaterialTheme.typography.bodySmall)
                    Text("Afternoon (${row.afternoonStatus ?: "—"}): School ${formatTime(row.afternoonPickupTime)} → Home ${formatTime(row.homeDropTime)}", style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

@Composable
fun NotificationsTab(state: ParentUiState, onRead: (String) -> Unit) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        item {
            Text("Notifications & Journey Alerts", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        }
        if (state.notifications.isEmpty()) {
            item { Text("No notifications yet.", color = ComposeColor.Gray) }
        }
        items(state.notifications) { n ->
            val unread = n.readAt == null
            Card(
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(
                    containerColor = if (unread) ComposeColor(0xFFE0F2FE) else ComposeColor.White,
                ),
                modifier = Modifier.fillMaxWidth(),
                onClick = { if (unread) onRead(n.id) },
            ) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text(n.title, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
                        Text(n.eventType, style = MaterialTheme.typography.labelSmall, color = ComposeColor.Gray)
                    }
                    Text(n.message, style = MaterialTheme.typography.bodySmall)
                    Text(n.createdAt.take(19).replace('T', ' '), style = MaterialTheme.typography.labelSmall, color = ComposeColor.Gray)
                }
            }
        }
    }
}

private fun formatTime(iso: String?): String {
    if (iso.isNullOrBlank()) return "—"
    return if (iso.length >= 16) iso.substring(11, 16) else iso
}
