SafeIP Lite V1.1.0
==================

Files
- SafeIP.plugin : Loon plugin configuration
- SafeIP.js     : Generic script called by the plugin

Setup
1. Register for an ipapi.is account and create a lookup-only (ro_) API key.
2. Create an AbuseIPDB API key.
3. Import SafeIP.plugin into Loon and make sure SafeIP.js is available at the relative path used by the plugin (same local folder, or host both files in the same directory and use the plugin URL).
4. Enter both keys in the plugin arguments.
5. Long-press a node and run "SafeIP IP质量检测".

Data sources
- ipapi.is: identifies the egress IP and supplies IP type / VPN / proxy / Tor / abuse flags.
- AbuseIPDB: supplies recent abuse confidence (maxAgeInDays=30 to stay within the Individual Free plan limit).
- Net.Coffee: free API cross-checks purity score and Claude IP-only verdict. No API key is required.

Scoring
- VPN: -5; Proxy: -15; Tor: -40 (highest one only).
- Abuse penalty: max(ipapi.is is_abuser ? 20 : 0, round(AbuseIPDB score * 0.4)).
- Datacenter / hosting classification does not deduct points.
- Net.Coffee score is displayed for comparison only; it is not added to or deducted from the local score.
- Grades: S 95-100, A 90-94, B 80-89, C 60-79, D 0-59.

Important
- This version has no backend, no scheduled task, no MITM, and no local cache.
- Requests to all three APIs are routed through the selected Loon node.
- If Net.Coffee is unavailable, the local score can still be produced; if either core source (ipapi.is or AbuseIPDB) fails, no formal score is produced.
- ipapi.is recommends keeping API keys server-side. This no-server design necessarily stores the lookup-only key in Loon plugin configuration. Do not publish a configured plugin or share your keys. Rotate the keys if exposed.
- Net.Coffee free API is for personal, testing and non-commercial use. Check current provider terms before public redistribution or commercial use.
- No live provider API call or iPhone Loon device test has been performed in this build. JavaScript syntax and mocked response flow were tested only.
