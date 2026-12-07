import org.jetbrains.kotlin.gradle.ExperimentalWasmDsl

plugins {
    kotlin("multiplatform") version "2.5.0"
    kotlin("plugin.serialization") version "2.5.0"
}

kotlin {
    @OptIn(ExperimentalWasmDsl::class)
    wasmJs {
        outputModuleName = "hello"
        nodejs()
        binaries.executable()
    }

    sourceSets {
        wasmJsMain.dependencies {
            implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.13.0")
            implementation("io.ktor:ktor-server-core:3.6.2")
            implementation("io.ktor:ktor-server-content-negotiation:3.6.2")
            implementation("io.ktor:ktor-serialization-kotlinx-json:3.6.2")
            implementation("org.jetbrains.kotlinx:kotlinx-browser:0.6.1")
        }
    }
}
