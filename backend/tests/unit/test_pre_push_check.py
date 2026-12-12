from tools.pre_push_check import Commit, check_commits, check_diff, check_files

# A tesztadatok darabokból állnak össze, hogy maga a tesztfájl ne bukjon el az ellenőrzőn.
DRIVE_PATH = "C:" + "\\Users\\" + "valaki\\projekt"
REAL_EMAIL = "valaki" + "@" + "gmail.com"
TOOL_TRAILER = "Co-" + "Authored-By: Bot <bot" + "@" + "tool.dev>"


def test_foreign_author_and_attribution_are_rejected():
    commits = [
        Commit("a" * 40, "csizmi", "Rendes magyar üzenet"),
        Commit("b" * 40, "valaki-más", "Idegen szerző"),
        Commit("c" * 40, "csizmi", f"Javítás\n\n{TOOL_TRAILER}"),
    ]
    problems = check_commits(commits, "csizmi")
    assert problems == ["bbbbbbb: idegen szerző ('valaki-más')", "ccccccc: eszköz-attribúció a commit-üzenetben"]


def test_added_lines_with_local_paths_or_emails_are_rejected():
    diff = "\n".join([
        "+++ b/backend/x.py",
        f"+PATH = r'{DRIVE_PATH}'",
        f"+CONTACT = '{REAL_EMAIL}'",
        f"-régi = '{REAL_EMAIL}'",  # törölt sor nem számít
    ])
    assert check_diff(diff) == ["backend/x.py: e-mail-cím", "backend/x.py: helyi felhasználói útvonal"]


def test_decorators_package_pins_and_example_addresses_are_not_emails():
    diff = "\n".join([
        "+++ b/app.py",
        '+@router.get("/tickers")',
        "+npm install -D vitest@2.1.8",
        '+sec_contact_email="valaki' + "@" + 'example.org"',
    ])
    assert check_diff(diff) == []


def test_secret_and_local_state_files_are_rejected():
    names = [".env", "backend/.env.local", ".env.example", "storage/ledger/NVDA.jsonl", "storage/ledger/.gitkeep", "x.sqlite"]
    flagged = [problem.split(":")[0] for problem in check_files(names)]
    assert flagged == [".env", "backend/.env.local", "storage/ledger/NVDA.jsonl", "x.sqlite"]
