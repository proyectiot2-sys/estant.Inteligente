allprojects {
    repositories {
        google()
        mavenCentral()
    }
}

// La app guarda sus salidas en flutter_app/build (la ruta que espera Flutter).
// Los plugins conservan su build local en el pub cache para evitar el error
// "different roots" entre C: y D: al sincronizar con Android Studio.
val newBuildDir: Directory =
    rootProject.layout.buildDirectory
        .dir("../../build")
        .get()
rootProject.layout.buildDirectory.value(newBuildDir)

subprojects {
    if (project.name == "app") {
        project.layout.buildDirectory.value(newBuildDir.dir(project.name))
    }
}
subprojects {
    project.evaluationDependsOn(":app")
}

tasks.register<Delete>("clean") {
    delete(rootProject.layout.buildDirectory)
}
