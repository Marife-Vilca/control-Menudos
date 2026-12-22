plugins {
    alias(libs.plugins.android.application) apply false
    // AGP 9 ya trae Kotlin: solo se declara el plugin de Compose.
    alias(libs.plugins.kotlin.compose) apply false
}
