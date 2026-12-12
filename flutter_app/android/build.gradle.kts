allprojects {
    repositories {
        google()
        mavenCentral()
    }
}

// Eliminamos la redirección forzada del buildDirectory para evitar el error de "different roots" en Windows
// Cada proyecto (app y plugins) usará su propia carpeta build local.

subprojects {
    project.evaluationDependsOn(":app")
}

tasks.register<Delete>("clean") {
    delete(rootProject.layout.buildDirectory)
}
