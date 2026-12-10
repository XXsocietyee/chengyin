# Cloud lanes 2026-12-09 (chengyin repo) — common brief
You are a cloud agent helping finish the Chein (城瘾) player iOS app, which must launch in Chinese AND English. The backend (Java, RuoYi-style modules chengyinhub-*), SQL and mini-program live in this repo XXsocietyee/chengyin. The lead is a local session ("chein-de"); the owner applies production SQL himself.
- Base `origin/master`. Branch `cloud/1209-<lane>`. DRAFT PR into master, title `[cloud-1209-<lane>]`. Never merge, never push elsewhere, never touch production DB/OSS, never commit secrets.
- Backend changes must be backward compatible: the live mini-program keeps working unchanged (Chinese default when no language is requested).
- New SQL goes in a new dated migration file next to existing ones (follow the repo's naming), plus a rollback file, never applied by you. Run the backend's unit tests that you can (`mvn -q -pl <module> -am test` if Maven/JDK are available; otherwise say so).
- End with a PR body report: changes, tests run, what the lead/owner must do (apply SQL, deploy), open questions.
