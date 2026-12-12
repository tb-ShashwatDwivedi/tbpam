# 1. Master Data Modules

> Source: `Master_Data_tbPAM.xlsx` (Sheet1)

I would divide the initial master data into 18 modules.

## A. Core organizational master data

Foundation for multi-tenant enterprise deployments

### 1. Organization / Tenant Master

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Tenant ID |  | Yes | CyberSIO |
| Organization name |  | Yes | CyberSIO |
| Organization code |  | Yes | CyberSIO |
| Domain |  | Yes | CyberSIO |
| Subscription/license type |  | Yes | CyberSIO |
| Tenant status |  | Yes | CyberSIO |
| Time zone |  | No |  |
| Default language |  | No |  |
| Data residency |  | No |  |
| Retention policy |  | No |  |

### 2. User & Identity Master

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| User ID |  | Yes | tbPAM |
| Username |  | Yes | tbPAM |
| Email |  | Yes | tbPAM |
| First/last name |  | Yes | tbPAM |
| Authentication source |  | Yes | tbPAM |
| MFA status |  | Yes | tbPAM |
| Department |  | Yes | tbPAM |
| Designation |  | Yes | tbPAM |
| User status |  | Yes | tbPAM |
| Last login |  | Yes | tbPAM |
| Account expiry |  | Yes | tbPAM |
| External identity ID |  | No |  |

### 3. Department / Business Unit Master

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Department ID, name, code |  | No |  |
| Business unit |  | No |  |
| Cost center |  | No |  |
| Department head |  | No |  |
| Parent department |  | No |  |
| Status |  | No |  |

### 4. Role & Permission Master

| Role | Responsibility | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Super Admin | Platform-wide administration | Yes | CyberSIO |
| Tenant Admin | Tenant configuration | Yes | CyberSIO |
| PAM Admin | PAM configuration | Yes | tbPAM |
| Vault Admin | Vault and safe management | Yes | tbPAM |
| Security Admin | Security policies | Yes | tbPAM |
| Auditor | Read-only audit access | Yes | tbPAM |
| Approver | Access approval | Yes | tbPAM |
| Operator | Privileged session operations | Yes | tbPAM |
| Requester | Request privileged access | Yes | tbPAM |
| Session Reviewer | Review session recordings | Yes | tbPAM |

### 5. Identity Provider Master

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Local authentication |  | yes | tbPAM |
| Active Directory |  | yes | tbPAM |
| LDAP |  | yes | tbPAM |
| Microsoft Entra ID |  | No |  |
| SAML 2.0 |  | No |  |
| OpenID Connect |  | No |  |
| RADIUS |  | No |  |

Include provider URL, tenant-specific configuration, certificate references, sync schedule, connection status and attribute mapping.

## B. Infrastructure master data

### 6. Target System / Asset Master

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Asset ID |  | Yes |  |
| Hostname |  | Yes |  |
| IP address / FQDN |  | Yes |  |
| Operating system |  | Yes |  |
| OS version |  | No |  |
| Environment (Production, UAT, Dev) |  | No |  |
| Asset type |  | No |  |
| Location / Data center |  | No |  |
| Network zone |  | No |  |
| Business owner |  | No |  |
| Technical owner |  | No |  |
| Criticality |  | No |  |
| Tags |  | No |  |
| Asset status |  | No |  |

### 7. Platform Master

| Platform | Connection protocol | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Windows Server | RDP | Yes |  |
| Linux | SSH | Yes |  |
| Unix | SSH | Yes |  |
| VMware | SSH / Web | Yes |  |
| Database | Native DB / SSH | Yes |  |
| Cisco Network | SSH | Yes |  |
| Fortinet | SSH / Web | Yes |  |
| Kubernetes | API / SSH | Yes |  |
| AWS | API / SSH | Yes |  |
| Azure | API / RDP / SSH | Yes |  |

### 8. Protocol Master

| Protocol | Default port | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| SSH | 22 | Yes |  |
| RDP | 3389 | Yes |  |
| VNC | 5900 | Yes |  |
| Telnet | 23 | Yes |  |
| MySQL | 3306 | Yes |  |
| PostgreSQL | 5432 | Yes |  |
| MS SQL | 1433 | Yes |  |

Store port as a default, not a mandatory fixed value. Actual target configurations must support custom ports.

### 9. Environment Master

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Production |  | No |  |
| Staging |  | No |  |
| UAT |  | No |  |
| Development |  | No |  |
| Testing |  | No |  |
| Disaster Recovery |  | No |  |

### 10. Asset Group Master

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Group name |  | No |  |
| Group description |  | No |  |
| Group type |  | No |  |
| Dynamic/static membership |  | No |  |
| Membership criteria |  | No |  |
| Linked assets |  | No |  |
| Owner |  | No |  |
| Status |  | No |  |

## C. Vault and privileged account master data

### 11. Vault Master

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Vault ID |  | Yes | tbPAM Vault |
| Vault name |  | Yes | tbPAM Vault |
| Vault type |  | Yes | tbPAM Vault |
| Encryption configuration |  | Yes | tbPAM Vault |
| Key management provider |  | Yes | tbPAM Vault |
| Key rotation configuration |  | Yes | tbPAM Vault |
| Backup policy |  | Yes | tbPAM Vault |
| Recovery configuration |  | Yes | tbPAM Vault |
| Status |  | Yes | tbPAM Vault |

### 12. Safe Master

Safes are logical containers that isolate privileged accounts and their associated permissions. *(Remarks: NA; Tool: Similar to tbPAM Vault)*

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Safe ID |  | NA | Similar to tbPAM Vault |
| Safe name |  | NA | Similar to tbPAM Vault |
| Safe description |  | NA | Similar to tbPAM Vault |
| Safe owner |  | NA | Similar to tbPAM Vault |
| Linked vault |  | NA | Similar to tbPAM Vault |
| Safe members |  | NA | Similar to tbPAM Vault |
| Permission assignments |  | NA | Similar to tbPAM Vault |
| Account retention policy |  | NA | Similar to tbPAM Vault |
| Access policy |  | NA | Similar to tbPAM Vault |
| Status |  | NA | Similar to tbPAM Vault |

**Example safes:** *(Remarks: NA; Tool: Similar to tbPAM Vault)*

*Table metadata: Remarks: NA; Tool: Similar to tbPAM Vault.*

| Safe | Purpose | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Windows-Prod | Production Windows credentials | NA | Similar to tbPAM Vault |
| Linux-Prod | Production Linux credentials | NA | Similar to tbPAM Vault |
| Database-Admin | Database administrator accounts | NA | Similar to tbPAM Vault |
| Network-Admin | Network device credentials | NA | Similar to tbPAM Vault |
| Cloud-Admin | Cloud privileged identities | NA | Similar to tbPAM Vault |
| BreakGlass | Emergency privileged access | NA | Similar to tbPAM Vault |

### 13. Account Type Master

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Local Administrator |  | Yes |  |
| Domain Administrator |  | Yes |  |
| Root |  | Yes |  |
| SSH User |  | Yes |  |
| Database Administrator |  | Yes |  |
| Service Account |  | No |  |
| Application Account |  | No |  |
| Cloud IAM Account |  | No |  |
| Network Administrator |  | No |  |
| Emergency Account |  | No |  |

### 14. Privileged Account Master

This is the actual account onboarded into tbPAM. *(Remarks: No)*

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Account ID |  | No |  |
| Account name |  | No |  |
| Username |  | No |  |
| Account type |  | No |  |
| Target asset |  | No |  |
| Platform |  | No |  |
| Safe |  | No |  |
| Vault reference |  | No |  |
| Credential reference |  | No |  |
| Authentication method |  | No |  |
| Account owner |  | No |  |
| Discovery source |  | No |  |
| Last password rotation |  | No |  |
| Next password rotation |  | No |  |
| Last verification |  | No |  |
| Account status |  | No |  |
| Reconciliation status |  | No |  |

Never store plaintext passwords, private keys, or tokens in ordinary master-data columns. Store encrypted secrets in the vault and reference them using secure identifiers. *(Remarks: No)*

## D. Security policy and privileged access controls

The control plane that makes tbPAM an enterprise PAM product

### 15. Master Policy

Define global security policies with platform-specific and account-specific overrides.

| Policy category | Master data / configuration | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Access control | Allowed users, groups, roles | Yes |  |
| Approval | Single or dual approval | Yes |  |
| Credential access | Show, hide, copy restrictions | No |  |
| Checkout | Exclusive account checkout | Yes |  |
| One-time access | One-time credential access | No |  |
| Password rotation | Rotation frequency | Yes |  |
| Password verification | Verification frequency | Yes |  |
| Session management | Mandatory session proxy | Yes |  |
| Session recording | Recording enabled/disabled | Yes |  |
| Session timeout | Idle and maximum duration | Yes |  |
| Audit | Audit retention | Yes |  |
| Access window | Allowed days and times | Yes |  |
| MFA | Required authentication level | Yes |  |
| Emergency access | Break-glass controls | Yes |  |

### 16. Password & Credential Policy Master

**Prepopulate password-generation profiles:**

| Configuration | Example default | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Minimum length | 20 | Yes | CyberSIO |
| Maximum length | 64 | Yes | CyberSIO |
| Uppercase | Required | Yes | CyberSIO |
| Lowercase | Required | Yes | CyberSIO |
| Numeric | Required | Yes | CyberSIO |
| Special characters | Required | Yes | CyberSIO |
| Repeated characters | Restricted | Yes | CyberSIO |
| Password history | 12 | Yes | CyberSIO |
| Rotation interval | 30 days | Yes | CyberSIO |
| Verification interval | 7 days | No |  |

**Also support:**

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| SSH private-key management |  | No |  |
| SSH key passphrases |  | No |  |
| API tokens |  | No |  |
| Database credentials |  | No |  |
| Cloud access keys |  | No |  |
| Certificate-based authentication |  | No |  |

### 17. Access Request & Approval Workflow Master

**Prepopulate workflow templates:**

| Workflow | Approval | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Standard server access | Manager | Yes |  |
| Production access | Manager + System Owner | No |  |
| Database administrator | DBA + Security | Yes |  |
| Network administrator | Network Owner | No |  |
| Vendor access | Sponsor + PAM Admin | No |  |
| Emergency access | Emergency authorization + post-review | No |  |

**Workflow configuration:** *(Remarks: No)*

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Workflow ID |  | Yes |  |
| Workflow name |  | Yes |  |
| Request type |  | Yes |  |
| Approval stages |  | No |  |
| Approver role/group |  | No |  |
| Approval timeout |  | Yes |  |
| Escalation rules |  | Yes |  |
| Rejection handling |  | Yes |  |
| Access duration |  | Yes |  |
| Emergency bypass rules |  | No |  |
| Post-access review requirement |  | No |  |

### 18. Session Management Configuration Master

Since you use Guacamole, this module deserves special attention.

| Configuration | Suggested initial value | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| SSH | Enabled | Yes |  |
| RDP | Enabled | Yes |  |
| VNC | Optional | Yes |  |
| Session recording | Enabled | Yes |  |
| Session playback | Enabled | Yes |  |
| Session idle timeout | 15 minutes | No |  |
| Maximum session duration | 8 hours | No |  |
| Clipboard | Restricted by default | No |  |
| File transfer | Restricted by default | Yes |  |
| Drive mapping | Disabled by default | No |  |
| Session watermark | Enabled | No |  |

**Additional configuration:** *(Remarks: Yes)*

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Guacamole connection parameters |  | Yes |  |
| Session recording storage location |  | Yes |  |
| Recording encryption |  | Yes |  |
| Playback permissions |  | Yes |  |
| Session tagging |  | No |  |
| Concurrent session limits |  | Yes |  |
| Session termination policy |  | Yes |  |
| SSH command auditing |  | Yes |  |
| Session recording retention |  | Yes |  |
| Screen resolution and display settings |  | Yes |  |

### 19. Access Schedule Master

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Business hours |  | Yes |  |
| Weekday access |  | Yes |  |
| Weekend access |  | Yes |  |
| Holiday calendar |  | Yes |  |
| Temporary access windows |  | Yes |  |
| Maintenance windows |  | Yes |  |
| Emergency access windows |  | Yes |  |
| Time zone |  | Yes |  |

### 20. Emergency Access / Break-glass Master

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Emergency account category |  | Yes |  |
| Authorized emergency users |  | No |  |
| Emergency approval policy |  | No |  |
| Maximum emergency access duration |  | No |  |
| Mandatory justification |  | No |  |
| Alert recipients |  | No |  |
| Automatic credential rotation after use |  | Yes |  |
| Mandatory post-event review |  | No |  |

## E. Operations, integrations and governance

### 21. Credential Rotation Configuration Master

**Prepopulate rotation profiles:**

| Profile | Rotation frequency | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Critical production | 15 days | No |  |
| Standard production | 30 days | No |  |
| Development | 60 days | No |  |
| Service accounts | 30 days, subject to dependency checks | No |  |
| Break-glass | After every use | Yes |  |

**Fields:** *(Remarks: No)*

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Rotation method |  | Yes |  |
| Rotation schedule |  | No |  |
| Password complexity profile |  | Yes |  |
| Reconciliation account reference |  | No |  |
| Retry count |  | No |  |
| Retry interval |  | No |  |
| Verification after rotation |  | Yes |  |
| Failure notification |  | Yes |  |
| Dependency handling |  | No |  |
| Next execution time |  | No |  |

### 22. Discovery & Onboarding Configuration Master

Configure how tbPAM discovers privileged accounts and target systems.

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Discovery source |  | Yes |  |
| Network range |  | No |  |
| Scan schedule |  | No |  |
| Discovery protocol |  | Yes |  |
| Discovery credentials reference |  | Yes |  |
| Supported operating systems |  | Yes |  |
| Account discovery patterns |  | No |  |
| Exclusion patterns |  | No |  |
| Duplicate detection rules |  | No |  |
| Automatic onboarding rules |  | No |  |
| Default safe assignment |  | No |  |
| Default platform assignment |  | No |  |

### 23. Notification Master

| Event | Notification | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Access requested | Email / in-app | No |  |
| Access approved | Email / in-app | No |  |
| Access rejected | Email / in-app | No |  |
| Privileged login | Email / SIEM | No |  |
| Failed login | Email / SIEM | No |  |
| Password rotation failure | Email / SIEM | No |  |
| Emergency access | Immediate alert | No |  |
| Policy modification | Audit alert | No |  |
| Session terminated | In-app | No |  |

**Supported channels:** *(Remarks: Yes)*

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| SMTP |  | Yes |  |
| Microsoft Teams |  | No |  |
| Slack |  | No |  |
| Telegram |  | No |  |
| Webhooks |  | No |  |
| Syslog |  | Yes |  |

### 24. Integration Master

| Integration | Purpose | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Active Directory / LDAP | Identity synchronization | Yes |  |
| Entra ID | Enterprise identity | No |  |
| SIEM / OpenSearch | Security event forwarding | Yes |  |
| ServiceNow | ITSM and approval tickets | No |  |
| Jira | Incident and change management | No |  |
| SMTP | Email notifications | Yes |  |
| Ansible | Infrastructure automation | No |  |
| REST API | External automation | No |  |
| Syslog | Centralized logging | Yes |  |
| HSM / KMS | Cryptographic key management | Yes |  |

Store integration configuration, endpoints, authentication references, connection tests, health status, and sync schedules.

### 25. Audit & Compliance Master

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Audit event categories |  | Yes |  |
| Audit retention policy |  | No |  |
| Immutable audit storage configuration |  | No |  |
| Audit export configuration |  | No |  |
| Compliance framework |  | No |  |
| Session evidence retention |  | No |  |
| Access review frequency |  | No |  |
| Periodic certification rules |  | No |  |
| Administrative activity tracking |  | Yes |  |

### 26. License & Subscription Master

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| License type |  | No |  |
| Maximum users |  | No |  |
| Maximum managed assets |  | No |  |
| Maximum privileged accounts |  | No |  |
| Concurrent sessions |  | No |  |
| Recording storage quota |  | No |  |
| Feature entitlements |  | No |  |
| License expiry |  | No |  |
| Grace period |  | No |  |
| License status |  | No |  |

### 27. System Configuration Master

| Field / Item | Details | Remarks as of 10/12/2026 (Yes/No) | Tool |
| --- | --- | --- | --- |
| Global settings |  | No |  |
| Default timezone |  | No |  |
| Date/time format |  | No |  |
| Branding |  | No |  |
| Password authentication settings |  | Yes |  |
| MFA settings |  | Yes |  |
| Session defaults |  |  |  |
| File upload limits |  | No |  |
| API rate limits |  | No |  |
| Backup configuration |  | No |  |
| Maintenance windows |  | No |  |
| System health thresholds |  | No |  |
