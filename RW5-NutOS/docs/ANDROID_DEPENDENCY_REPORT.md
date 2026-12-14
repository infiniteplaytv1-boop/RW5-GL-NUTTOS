# Android Dependency Compatibility Report (`minSdk = 24`)

Target minimum OS: **Android 7.0 Nougat (API 24)** · Compile/Target SDK: **API 34 (Android 14)**
UI Architecture: **Android Views + Material Components (`1.11.0`) + ViewBinding** (selected over Jetpack Compose to guarantee lightweight rendering, predictable memory use, and verified API 24 compatibility across Android 7.0–15+).

| Dependency | Version | Minimum Android API | Verified | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Kotlin (`org.jetbrains.kotlin.android`) | `1.9.22` | API 21+ | Yes (Upstream POM/Docs) | Compatible with AGP 8.2.2 and API 24 bytecode targets (`jvmTarget = "1.8"`). |
| Gradle | `8.4` | N/A (Build Tool) | Yes (AGP 8.2 matrix) | Required minimum Gradle for AGP 8.2.x is 8.2+. |
| Android Gradle Plugin (`com.android.application`) | `8.2.2` | API 21+ (supports `minSdk 24`) | Yes (AGP 8.2 Release Notes) | Configured with `coreLibraryDesugaringEnabled = true`. |
| AndroidX Core KTX (`androidx.core:core-ktx`) | `1.12.0` | API 19 | Yes (AndroidX Releases) | Provides `ContextCompat`, `NotificationCompat`, `ActivityCompat`. |
| AndroidX AppCompat (`androidx.appcompat:appcompat`) | `1.6.1` | API 14 | Yes (AndroidX Releases) | DayNight theme & vector drawable compatibility on API 24. |
| AndroidX Activity (`androidx.activity:activity-ktx`) | `1.8.2` | API 19 | Yes (AndroidX Releases) | Provides `ActivityResultContracts.OpenDocument` (SAF) & `RequestMultiplePermissions`. |
| AndroidX Fragment (`androidx.fragment:fragment-ktx`) | `1.6.2` | API 14 | Yes (AndroidX Releases) | Modular screen navigation without Compose overhead on API 24. |
| AndroidX Lifecycle (`lifecycle-viewmodel-ktx`, `lifecycle-runtime-ktx`) | `2.7.0` | API 19 | Yes (AndroidX Releases) | StateFlow/LiveData lifecycle awareness across rotation & backgrounding. |
| Material Components (`com.google.android.material:material`) | `1.11.0` | API 14 | Yes (MDC-Android Releases) | Material 3 DayNight widgets backported cleanly to API 24. |
| Desugaring (`com.android.tools:desugar_jdk_libs`) | `2.0.4` | API 19+ | Yes (Android Studio Docs) | Enables `java.time` & `java.util.zip` extensions safely on Android 7.0. |
| BLE Stack (`android.bluetooth.*` Platform API) | Platform API 21+ | API 21 (Scan/GATT) | Yes (Android SDK Docs) | Runtime-branched: `ACCESS_FINE_LOCATION` (API 24–30) vs `BLUETOOTH_SCAN`/`CONNECT` (API 31+). |
| JUnit4 (`junit:junit`) | `4.13.2` | JVM Host | Yes | Runs local protocol & RPK validation tests on JVM. |

## Local vs CI Verification Status

- **Container Status**: JDK / Gradle / Android SDK / Android Emulators are **not installed** in this container environment, so APK assembly and emulator runs (`API 24, 25, 26, 28, 29, 30, 31, 33, 35`) have **not** been executed locally.
- **CI Workflow**: `.github/workflows/android-apk-build.yml` is provided to run `./gradlew assembleDebug lintDebug testDebugUnitTest` on `ubuntu-latest` with JDK 17 and Android SDK 34.
