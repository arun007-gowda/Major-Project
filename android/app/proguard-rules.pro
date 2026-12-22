# Keep Room, OkHttp, and SaveBox telemetry models
-keep class com.savebox.monitor.model.** { *; }
-keep class com.savebox.monitor.data.local.** { *; }
-keep class com.savebox.monitor.data.network.** { *; }

# Standard R8 rules for OkHttp 4 / Okio / Coroutines
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
-keepattributes Signature, InnerClasses, EnclosingMethod, *Annotation*
