plugins {
    // bytebox applies `java` and TeaVM 0.15.0 (org.teavm) itself and adds bytebox-core.
    id("dev.gmitch215.bytebox") version "1.0.4"
}

repositories { mavenCentral() }

// TeaVM 0.15.0 (pinned by bytebox) reads class files up to Java 21.
tasks.withType<JavaCompile> { options.release = 21 }

bytebox {
    handlerClass = "hello.HelloWorker"

    wrangler {
        name = "hello-java"
        compatibilityDate = "2026-12-01"
    }
}
