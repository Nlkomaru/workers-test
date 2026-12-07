plugins {
    java
    id("org.teavm") version "0.17.1"
}

repositories { mavenCentral() }

tasks.withType<JavaCompile> { options.release = 25 }

dependencies {
    implementation(teavm.libs.jsoApis)
}


teavm {
    wasmGC {
        mainClass = "hello.Main"
        outputDir = file("build/teavm")
        targetFileName = "hello.wasm"
        obfuscated = true
        strict = false
        debugInformation = false
        sourceMap = false
        copyRuntime = true
        optimization = org.teavm.gradle.api.OptimizationLevel.AGGRESSIVE
    }
}
