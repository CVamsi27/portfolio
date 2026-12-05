plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "work.buildora.healthsync"
    compileSdk = 36
    defaultConfig {
        applicationId = "work.buildora.healthsync"
        minSdk = 28
        targetSdk = 35
        versionCode = 5
        versionName = "0.3.2"
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    signingConfigs {
        // Stable signing identity for auto-updates: CI runners generate a
        // fresh debug keystore per run, which would break every upgrade
        // install ("App not installed"). Preference: KEYSTORE_PATH env ->
        // committed nova-release.keystore -> debug fallback.
        val envKeystore = System.getenv("KEYSTORE_PATH")
        val stableKeystore = file("nova-release.keystore")
        if (!envKeystore.isNullOrBlank() && file(envKeystore).exists()) {
            create("release") {
                storeFile = file(envKeystore)
                storePassword = System.getenv("KEYSTORE_PASSWORD") ?: ""
                keyAlias = System.getenv("KEY_ALIAS") ?: ""
                keyPassword = System.getenv("KEY_PASSWORD") ?: ""
            }
        } else if (stableKeystore.exists()) {
            create("release") {
                storeFile = stableKeystore
                storePassword = "nova-companion-signing"
                keyAlias = "nova"
                keyPassword = "nova-companion-signing"
            }
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
            val customRelease = signingConfigs.findByName("release")
            signingConfig = customRelease ?: signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

dependencies {
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation(platform("androidx.compose:compose-bom:2025.06.01"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.animation:animation")
    implementation("androidx.health.connect:connect-client:1.1.0")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.1")
    testImplementation("junit:junit:4.13.2")
    // Real org.json on the unit-test classpath (android.jar ships unimplemented stubs).
    testImplementation("org.json:json:20240303")
}
