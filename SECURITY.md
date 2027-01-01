# Security policy

Please report vulnerabilities privately through [GitHub Security Advisories](https://github.com/hacimertgokhan/blood-anything/security/advisories/new). Include the commit, operating system, Node and Blood versions, impact and a minimal reproduction with synthetic data. Keep exploit details and sensitive logs out of public issues and pull requests.

Security fixes target the current main branch. Maintainers will assess the report, discuss a fix and coordinate disclosure with the reporter.

## Running migrations safely

Inspect project commands, manifests and adapters before running them. Verification executes programs with your current permissions, environment and working directory. Use disposable test data. Recording repeats commands and can repeat writes. Avoid production credentials and network access when testing unfamiliar projects.

Keep local captures private. Base64 output is reversible. Check fixtures, screenshots and mismatch previews before sharing them.
