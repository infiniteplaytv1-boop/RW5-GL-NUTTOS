package com.rw5.companion.ui

import android.os.Build
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.SeekBar
import android.widget.TextView
import android.widget.Toast
import androidx.fragment.app.Fragment
import com.google.android.material.switchmaterial.SwitchMaterial
import com.rw5.companion.ble.Rw5GattProtocol

class DashboardFragment : Fragment() {
    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        val ctx = requireContext()
        val act = requireActivity() as MainActivity
        val root = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(40, 40, 40, 40)
        }
        root.addView(TextView(ctx).apply {
            text = "RW5-NutOS Dashboard"
            textSize = 22f
        })
        root.addView(TextView(ctx).apply {
            text = "Device: Redmi Watch 5 Global (M2462W1)\nAndroid API: ${Build.VERSION.SDK_INT} (minSdk 24)\nTransport: ${act.bleManager.mode}\nBattery: 86% · Storage: 164 MB\nWeather Sync: Casablanca / Marrakech / Rabat"
            setPadding(0, 16, 0, 24)
        })
        root.addView(Button(ctx).apply {
            text = "Request BLE Permissions"
            setOnClickListener { act.requestBlePermissions() }
        })
        root.addView(Button(ctx).apply {
            text = "Connect Simulator Transport"
            setOnClickListener {
                act.bleManager.connectSimulator()
                Toast.makeText(ctx, "Connected to simulator", Toast.LENGTH_SHORT).show()
            }
        })
        root.addView(Button(ctx).apply {
            text = "Sync Detailed Morocco Weather"
            setOnClickListener {
                act.bleManager.sendCommand(Rw5GattProtocol.CMD_SYNC_WEATHER, "Casablanca:23C:Clear".toByteArray())
                Toast.makeText(ctx, "Synced detailed weather payload", Toast.LENGTH_SHORT).show()
            }
        })
        return root
    }
}

class RpkManagerFragment : Fragment() {
    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        val ctx = requireContext()
        val act = requireActivity() as MainActivity
        val root = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(40, 40, 40, 40)
        }
        root.addView(TextView(ctx).apply {
            text = "RPK Package Manager (SAF)"
            textSize = 20f
        })
        root.addView(TextView(ctx).apply {
            text = "Select .rpk QuickApp bundles via Android Storage Access Framework without legacy storage permissions."
            setPadding(0, 16, 0, 24)
        })
        root.addView(Button(ctx).apply {
            text = "Import .rpk File"
            setOnClickListener { act.pickRpkFileViaSaf() }
        })
        return root
    }
}

class MoroccoMapsGpsFragment : Fragment() {
    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        val ctx = requireContext()
        val act = requireActivity() as MainActivity
        val root = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(40, 40, 40, 40)
        }
        root.addView(TextView(ctx).apply {
            text = "Morocco Maps & GPS Workout Sync"
            textSize = 20f
        })
        root.addView(TextView(ctx).apply {
            text = "Push Morocco multi-stop itineraries (Tangier -> Rabat -> Casablanca -> Marrakech -> Fes -> Merzouga) and collect live GNSS tracks from the Exercises app."
            setPadding(0, 16, 0, 24)
        })
        listOf(
            "Imperial Cities: Rabat -> Fes -> Marrakech",
            "Atlantic Walk: Casablanca Corniche (5.2 km)",
            "Desert Route: Marrakech -> Ouarzazate -> Merzouga"
        ).forEach { itinerary ->
            root.addView(Button(ctx).apply {
                text = "Push Route: $itinerary"
                setOnClickListener {
                    act.bleManager.sendCommand(Rw5GattProtocol.CMD_ROUTE_PUSH, itinerary.toByteArray())
                    Toast.makeText(ctx, "Pushed Morocco itinerary to watch", Toast.LENGTH_SHORT).show()
                }
            })
        }
        root.addView(Button(ctx).apply {
            text = "Request Live Watch GNSS Fix"
            setOnClickListener {
                act.bleManager.sendCommand(Rw5GattProtocol.CMD_GPS_SYNC, byteArrayOf(0x01))
                Toast.makeText(ctx, "Requested GNSS track telemetry", Toast.LENGTH_SHORT).show()
            }
        })
        return root
    }
}

class SshWatchFragment : Fragment() {
    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        val ctx = requireContext()
        val act = requireActivity() as MainActivity
        val scroll = ScrollView(ctx)
        val root = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(40, 40, 40, 40)
        }
        root.addView(TextView(ctx).apply {
            text = "SSH to Watch (NuttX NSH)"
            textSize = 20f
        })
        root.addView(TextView(ctx).apply {
            text = "Target: nuttx@10.42.5.24:22 (ble0 GATT tunnel)\nHostKey: ssh-ed25519 RW5NutOSBES2700iBP"
            setPadding(0, 12, 0, 16)
        })
        val cmdInput = EditText(ctx).apply {
            hint = "Enter nsh command (e.g. uname -a, ps, gps)"
            setText("uname -a")
        }
        val outputView = TextView(ctx).apply {
            text = "nsh> ready\n"
            setPadding(0, 20, 0, 20)
        }
        root.addView(cmdInput)
        root.addView(Button(ctx).apply {
            text = "Run Over SSH / BLE"
            setOnClickListener {
                val cmd = cmdInput.text.toString().trim()
                if (cmd.isNotEmpty()) {
                    act.bleManager.sendCommand(Rw5GattProtocol.CMD_SSH_EXEC, cmd.toByteArray())
                    outputView.append("nsh> $cmd\n[queued via ble0 port 22]\n")
                }
            }
        })
        root.addView(outputView)
        scroll.addView(root)
        return scroll
    }
}

class WatchControlsFragment : Fragment() {
    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        val ctx = requireContext()
        val act = requireActivity() as MainActivity
        val scroll = ScrollView(ctx)
        val root = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(40, 40, 40, 40)
        }
        root.addView(TextView(ctx).apply {
            text = "Watchfaces, Controls & Firmware Guard"
            textSize = 20f
        })
        root.addView(TextView(ctx).apply { text = "Display Brightness" })
        root.addView(SeekBar(ctx).apply {
            max = 100
            progress = 75
            setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                override fun onProgressChanged(sb: SeekBar?, p: Int, fromUser: Boolean) {
                    if (fromUser) act.bleManager.sendCommand(Rw5GattProtocol.CMD_SET_BRIGHTNESS, byteArrayOf(p.toByte()))
                }
                override fun onStartTrackingTouch(sb: SeekBar?) {}
                override fun onStopTrackingTouch(sb: SeekBar?) {}
            })
        })
        root.addView(SwitchMaterial(ctx).apply {
            text = "Do Not Disturb"
            setOnCheckedChangeListener { _, checked ->
                act.bleManager.sendCommand(Rw5GattProtocol.CMD_SET_DND, byteArrayOf(if (checked) 1 else 0))
            }
        })
        root.addView(SwitchMaterial(ctx).apply {
            text = "Always-On Display"
            setOnCheckedChangeListener { _, checked ->
                act.bleManager.sendCommand(Rw5GattProtocol.CMD_SET_AOD, byteArrayOf(if (checked) 1 else 0))
            }
        })
        listOf("Liquid Horizon", "Chrono 26", "Telemetry Lua").forEachIndexed { idx, wf ->
            root.addView(Button(ctx).apply {
                text = "Activate Watchface: $wf"
                setOnClickListener {
                    act.bleManager.sendCommand(Rw5GattProtocol.CMD_WF_SELECT, byteArrayOf(idx.toByte()))
                    Toast.makeText(ctx, "Sent watchface select #$idx", Toast.LENGTH_SHORT).show()
                }
            })
        }
        root.addView(TextView(ctx).apply {
            text = "Firmware Guard: Flashing Disabled — protected partitions (bootloader, calibration, factory, radio_nv, recovery) are write-locked."
            setPadding(0, 24, 0, 12)
        })
        root.addView(Button(ctx).apply {
            text = "Flash Firmware (Locked for Safety)"
            isEnabled = false
        })
        scroll.addView(root)
        return scroll
    }
}
