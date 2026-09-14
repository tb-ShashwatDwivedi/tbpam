export const mapping = [
  {
    "dynamic_templates": [
      {
        "string_as_keyword": {
          "match_mapping_type": "string",
          "mapping": {
            "type": "keyword"
          }
        }
      }
    ],
    "date_detection": false,
    "properties": {
      "@timestamp": {
        "type": "date"
      },
      "@version": {
        "type": "text"
      },
      "GeoLocation": {
        "properties": {
          "area_code": {
            "type": "long"
          },
          "city_name": {
            "type": "keyword"
          },
          "continent_code": {
            "type": "text"
          },
          "coordinates": {
            "type": "double"
          },
          "country_code2": {
            "type": "text"
          },
          "country_code3": {
            "type": "text"
          },
          "country_name": {
            "type": "keyword"
          },
          "dma_code": {
            "type": "long"
          },
          "ip": {
            "type": "keyword"
          },
          "latitude": {
            "type": "double"
          },
          "location": {
            "type": "geo_point"
          },
          "longitude": {
            "type": "double"
          },
          "postal_code": {
            "type": "keyword"
          },
          "real_region_name": {
            "type": "keyword"
          },
          "region_name": {
            "type": "keyword"
          },
          "timezone": {
            "type": "text"
          }
        }
      },
      "agent": {
        "properties": {
          "id": {
            "type": "keyword"
          },
          "ip": {
            "type": "keyword"
          },
          "name": {
            "type": "keyword"
          }
        }
      },
      "cluster": {
        "properties": {
          "name": {
            "type": "keyword"
          },
          "node": {
            "type": "keyword"
          }
        }
      },
      "command": {
        "type": "keyword"
      },
      "data": {
        "properties": {
          "YARA": {
            "properties": {
              "api_customer": {
                "type": "keyword"
              },
              "log_type": {
                "type": "keyword"
              },
              "reference": {
                "type": "keyword"
              },
              "rule_author": {
                "type": "keyword"
              },
              "rule_description": {
                "type": "keyword"
              },
              "rule_name": {
                "type": "keyword"
              },
              "scanned_file": {
                "type": "keyword"
              },
              "tags": {
                "type": "keyword"
              }
            }
          },
          "action": {
            "type": "keyword"
          },
          "arch": {
            "type": "keyword"
          },
          "audit": {
            "properties": {
              "acct": {
                "type": "keyword"
              },
              "arch": {
                "type": "keyword"
              },
              "auid": {
                "type": "keyword"
              },
              "command": {
                "type": "keyword"
              },
              "cwd": {
                "type": "keyword"
              },
              "dev": {
                "type": "keyword"
              },
              "directory": {
                "properties": {
                  "inode": {
                    "type": "keyword"
                  },
                  "mode": {
                    "type": "keyword"
                  },
                  "name": {
                    "type": "keyword"
                  }
                }
              },
              "egid": {
                "type": "keyword"
              },
              "enforcing": {
                "type": "keyword"
              },
              "euid": {
                "type": "keyword"
              },
              "exe": {
                "type": "keyword"
              },
              "execve": {
                "properties": {
                  "a0": {
                    "type": "keyword"
                  },
                  "a1": {
                    "type": "keyword"
                  },
                  "a2": {
                    "type": "keyword"
                  },
                  "a3": {
                    "type": "keyword"
                  }
                }
              },
              "exit": {
                "type": "keyword"
              },
              "file": {
                "properties": {
                  "inode": {
                    "type": "keyword"
                  },
                  "mode": {
                    "type": "keyword"
                  },
                  "name": {
                    "type": "keyword"
                  }
                }
              },
              "fsgid": {
                "type": "keyword"
              },
              "fsuid": {
                "type": "keyword"
              },
              "gid": {
                "type": "keyword"
              },
              "id": {
                "type": "keyword"
              },
              "key": {
                "type": "keyword"
              },
              "list": {
                "type": "keyword"
              },
              "old-auid": {
                "type": "keyword"
              },
              "old-ses": {
                "type": "keyword"
              },
              "old_enforcing": {
                "type": "keyword"
              },
              "old_prom": {
                "type": "keyword"
              },
              "op": {
                "type": "keyword"
              },
              "pid": {
                "type": "keyword"
              },
              "ppid": {
                "type": "keyword"
              },
              "prom": {
                "type": "keyword"
              },
              "res": {
                "type": "keyword"
              },
              "session": {
                "type": "keyword"
              },
              "sgid": {
                "type": "keyword"
              },
              "srcip": {
                "type": "keyword"
              },
              "subj": {
                "type": "keyword"
              },
              "success": {
                "type": "keyword"
              },
              "suid": {
                "type": "keyword"
              },
              "syscall": {
                "type": "keyword"
              },
              "tty": {
                "type": "keyword"
              },
              "type": {
                "type": "keyword"
              },
              "uid": {
                "type": "keyword"
              }
            }
          },
          "aws": {
            "properties": {
              "accountId": {
                "type": "keyword"
              },
              "bytes": {
                "type": "long"
              },
              "createdAt": {
                "type": "date"
              },
              "dstaddr": {
                "type": "ip"
              },
              "end": {
                "type": "date"
              },
              "log_info": {
                "properties": {
                  "s3bucket": {
                    "type": "keyword"
                  }
                }
              },
              "region": {
                "type": "keyword"
              },
              "resource": {
                "properties": {
                  "instanceDetails": {
                    "properties": {
                      "launchTime": {
                        "type": "date"
                      },
                      "networkInterfaces": {
                        "properties": {
                          "privateIpAddress": {
                            "type": "ip"
                          },
                          "publicIp": {
                            "type": "ip"
                          }
                        }
                      }
                    }
                  }
                }
              },
              "service": {
                "properties": {
                  "action": {
                    "properties": {
                      "networkConnectionAction": {
                        "properties": {
                          "remoteIpDetails": {
                            "properties": {
                              "geoLocation": {
                                "type": "geo_point"
                              },
                              "ipAddressV4": {
                                "type": "ip"
                              }
                            }
                          }
                        }
                      }
                    }
                  },
                  "count": {
                    "type": "long"
                  },
                  "eventFirstSeen": {
                    "type": "date"
                  },
                  "eventLastSeen": {
                    "type": "date"
                  }
                }
              },
              "source": {
                "type": "keyword"
              },
              "source_ip_address": {
                "type": "ip"
              },
              "srcaddr": {
                "type": "ip"
              },
              "start": {
                "type": "date"
              },
              "updatedAt": {
                "type": "date"
              }
            }
          },
          "azureSignInStatus": {
            "properties": {
              "additionalDetails": {
                "type": "keyword"
              },
              "errorCode": {
                "type": "integer"
              },
              "failureReason": {
                "type": "keyword"
              }
            }
          },
          "cis": {
            "properties": {
              "benchmark": {
                "type": "keyword"
              },
              "error": {
                "type": "long"
              },
              "fail": {
                "type": "long"
              },
              "group": {
                "type": "keyword"
              },
              "notchecked": {
                "type": "long"
              },
              "pass": {
                "type": "long"
              },
              "result": {
                "type": "keyword"
              },
              "rule_title": {
                "type": "keyword"
              },
              "score": {
                "type": "long"
              },
              "timestamp": {
                "type": "keyword"
              },
              "unknown": {
                "type": "long"
              }
            }
          },
          "command": {
            "type": "keyword"
          },
          "data": {
            "type": "keyword"
          },
          "docker": {
            "properties": {
              "Action": {
                "type": "keyword"
              },
              "Actor": {
                "properties": {
                  "Attributes": {
                    "properties": {
                      "image": {
                        "type": "keyword"
                      },
                      "name": {
                        "type": "keyword"
                      }
                    }
                  }
                }
              },
              "Type": {
                "type": "keyword"
              },
              "from": {
                "type": "keyword"
              }
            }
          },
          "dpkg_status": {
            "type": "keyword"
          },
          "dstip": {
            "type": "keyword"
          },
          "dstport": {
            "type": "keyword"
          },
          "dstuser": {
            "type": "keyword"
          },
          "extra_data": {
            "type": "keyword"
          },
          "file": {
            "type": "keyword"
          },
          "gcp": {
            "properties": {
              "jsonPayload": {
                "properties": {
                  "authAnswer": {
                    "type": "keyword"
                  },
                  "queryName": {
                    "type": "keyword"
                  },
                  "responseCode": {
                    "type": "keyword"
                  },
                  "vmInstanceId": {
                    "type": "keyword"
                  },
                  "vmInstanceName": {
                    "type": "keyword"
                  }
                }
              },
              "resource": {
                "properties": {
                  "labels": {
                    "properties": {
                      "location": {
                        "type": "keyword"
                      },
                      "project_id": {
                        "type": "keyword"
                      },
                      "source_type": {
                        "type": "keyword"
                      }
                    }
                  },
                  "type": {
                    "type": "keyword"
                  }
                }
              },
              "severity": {
                "type": "keyword"
              }
            }
          },
          "gid": {
            "type": "keyword"
          },
          "github": {
            "properties": {
              "action": {
                "type": "keyword"
              },
              "actor": {
                "type": "keyword"
              },
              "actor_location": {
                "properties": {
                  "country_code": {
                    "type": "keyword"
                  }
                }
              },
              "org": {
                "type": "keyword"
              },
              "repo": {
                "type": "keyword"
              }
            }
          },
          "hardware": {
            "properties": {
              "cpu_cores": {
                "type": "long"
              },
              "cpu_mhz": {
                "type": "double"
              },
              "cpu_name": {
                "type": "keyword"
              },
              "ram_free": {
                "type": "long"
              },
              "ram_total": {
                "type": "long"
              },
              "ram_usage": {
                "type": "long"
              },
              "serial": {
                "type": "keyword"
              }
            }
          },
          "home": {
            "type": "keyword"
          },
          "id": {
            "type": "keyword"
          },
          "integration": {
            "type": "keyword"
          },
          "ms-graph": {
            "properties": {
              "@odata": {
                "properties": {
                  "type": {
                    "type": "keyword"
                  }
                }
              },
              "activationLockBypassCode": {
                "type": "keyword"
              },
              "activity": {
                "type": "keyword"
              },
              "activityDateTime": {
                "type": "date"
              },
              "activityOperationType": {
                "type": "keyword"
              },
              "activityResult": {
                "type": "keyword"
              },
              "activityType": {
                "type": "keyword"
              },
              "actor": {
                "properties": {
                  "@odata": {
                    "properties": {
                      "type": {
                        "type": "keyword"
                      }
                    }
                  },
                  "applicationDisplayName": {
                    "type": "keyword"
                  },
                  "applicationId": {
                    "type": "keyword"
                  },
                  "auditActorType": {
                    "type": "keyword"
                  },
                  "ipAddress": {
                    "type": "keyword"
                  },
                  "servicePrincipalName": {
                    "type": "keyword"
                  },
                  "type": {
                    "type": "keyword"
                  },
                  "userId": {
                    "type": "keyword"
                  },
                  "userPermissions": {
                    "type": "text"
                  },
                  "userPrincipalName": {
                    "type": "keyword"
                  }
                }
              },
              "actorDisplayName": {
                "type": "keyword"
              },
              "alertWebUrl": {
                "type": "keyword"
              },
              "androidSecurityPatchLevel": {
                "type": "keyword"
              },
              "appliedConditionalAccessPolicies": {
                "type": "keyword"
              },
              "assignedTo": {
                "type": "keyword"
              },
              "azureADDeviceId": {
                "type": "keyword"
              },
              "azureADRegistered": {
                "type": "keyword"
              },
              "category": {
                "type": "keyword"
              },
              "classification": {
                "type": "keyword"
              },
              "comments": {
                "type": "keyword"
              },
              "complianceGracePeriodExpirationDateTime": {
                "type": "date"
              },
              "complianceState": {
                "type": "keyword"
              },
              "componentName": {
                "type": "keyword"
              },
              "configurationManagerClientEnabledFeatures": {
                "type": "nested",
                "properties": {
                  "@odata": {
                    "properties": {
                      "type": {
                        "type": "keyword"
                      }
                    }
                  },
                  "compliancePolicy": {
                    "type": "keyword"
                  },
                  "deviceConfiguration": {
                    "type": "keyword"
                  },
                  "inventory": {
                    "type": "keyword"
                  },
                  "modernApps": {
                    "type": "keyword"
                  },
                  "resourceAccess": {
                    "type": "keyword"
                  },
                  "windowsUpdateForBusiness": {
                    "type": "keyword"
                  }
                }
              },
              "correlationId": {
                "type": "keyword"
              },
              "createdDateTime": {
                "type": "date"
              },
              "description": {
                "type": "text"
              },
              "detectionSource": {
                "type": "keyword"
              },
              "detectorId": {
                "type": "keyword"
              },
              "determination": {
                "type": "keyword"
              },
              "deviceActionResults": {
                "type": "nested",
                "properties": {
                  "@odata": {
                    "properties": {
                      "type": {
                        "type": "keyword"
                      }
                    }
                  },
                  "actionName": {
                    "type": "keyword"
                  },
                  "actionState": {
                    "type": "keyword"
                  },
                  "lastUpdatedDateTime": {
                    "type": "date"
                  },
                  "startDateTime": {
                    "type": "date"
                  }
                }
              },
              "deviceCategoryDisplayName": {
                "type": "keyword"
              },
              "deviceCount": {
                "type": "integer"
              },
              "deviceEnrollmentType": {
                "type": "keyword"
              },
              "deviceHealthAttestationState": {
                "type": "nested",
                "properties": {
                  "@odata": {
                    "properties": {
                      "type": {
                        "type": "keyword"
                      }
                    }
                  },
                  "attestationIdentityKey": {
                    "type": "keyword"
                  },
                  "bitLockerStatus": {
                    "type": "keyword"
                  },
                  "bootAppSecurityVersion": {
                    "type": "keyword"
                  },
                  "bootDebugging": {
                    "type": "keyword"
                  },
                  "bootManagerSecurityVersion": {
                    "type": "keyword"
                  },
                  "bootManagerVersion": {
                    "type": "keyword"
                  },
                  "bootRevisionListInfo": {
                    "type": "keyword"
                  },
                  "codeIntegrity": {
                    "type": "keyword"
                  },
                  "codeIntegrityCheckVersion": {
                    "type": "keyword"
                  },
                  "codeIntegrityPolicy": {
                    "type": "keyword"
                  },
                  "contentNamespaceUrl": {
                    "type": "keyword"
                  },
                  "contentVersion": {
                    "type": "keyword"
                  },
                  "dataExcutionPolicy": {
                    "type": "keyword"
                  },
                  "deviceHealthAttestationStatus": {
                    "type": "keyword"
                  },
                  "earlyLaunchAntiMalwareDriverProtection": {
                    "type": "keyword"
                  },
                  "healthAttestationSupportedStatus": {
                    "type": "keyword"
                  },
                  "healthStatusMismatchInfo": {
                    "type": "keyword"
                  },
                  "issuedDateTime": {
                    "type": "date"
                  },
                  "lastUpdateDateTime": {
                    "type": "date"
                  },
                  "operatingSystemKernelDebugging": {
                    "type": "keyword"
                  },
                  "operatingSystemRevListInfo": {
                    "type": "keyword"
                  },
                  "pcr0": {
                    "type": "keyword"
                  },
                  "pcrHashAlgorithm": {
                    "type": "keyword"
                  },
                  "resetCount": {
                    "type": "keyword"
                  },
                  "restartCount": {
                    "type": "keyword"
                  },
                  "safeMode": {
                    "type": "keyword"
                  },
                  "secureBoot": {
                    "type": "keyword"
                  },
                  "secureBootConfigurationPolicyFingerPrint": {
                    "type": "keyword"
                  },
                  "testSigning": {
                    "type": "keyword"
                  },
                  "tpmVersion": {
                    "type": "keyword"
                  },
                  "virtualSecureMode": {
                    "type": "keyword"
                  },
                  "windowsPE": {
                    "type": "keyword"
                  }
                }
              },
              "deviceName": {
                "type": "keyword"
              },
              "deviceRegistrationState": {
                "type": "keyword"
              },
              "displayName": {
                "type": "keyword"
              },
              "easActivated": {
                "type": "keyword"
              },
              "easActivationDateTime": {
                "type": "date"
              },
              "easDeviceId": {
                "type": "keyword"
              },
              "emailAddress": {
                "type": "keyword"
              },
              "enrolledDateTime": {
                "type": "date"
              },
              "enrollmentProfileName": {
                "type": "keyword"
              },
              "ethernetMacAddress": {
                "type": "keyword"
              },
              "evidence": {
                "type": "nested",
                "properties": {
                  "_comment": {
                    "type": "keyword"
                  }
                }
              },
              "exchangeAccessState": {
                "type": "keyword"
              },
              "exchangeAccessStateReason": {
                "type": "keyword"
              },
              "exchangeLastSuccessfulSyncDateTime": {
                "type": "date"
              },
              "firstActivityDateTime": {
                "type": "date"
              },
              "freeStorageSpaceInBytes": {
                "type": "keyword"
              },
              "iccid": {
                "type": "keyword"
              },
              "id": {
                "type": "keyword"
              },
              "imei": {
                "type": "keyword"
              },
              "incidentId": {
                "type": "keyword"
              },
              "incidentWebUrl": {
                "type": "keyword"
              },
              "isEncrypted": {
                "type": "keyword"
              },
              "isSupervised": {
                "type": "keyword"
              },
              "jailBroken": {
                "type": "keyword"
              },
              "lastActivityDateTime": {
                "type": "date"
              },
              "lastSyncDateTime": {
                "type": "date"
              },
              "lastUpdateDateTime": {
                "type": "date"
              },
              "managedDeviceName": {
                "type": "keyword"
              },
              "managedDeviceOwnerType": {
                "type": "keyword"
              },
              "managedDevices": {
                "type": "nested",
                "properties": {
                  "deviceName": {
                    "type": "keyword"
                  },
                  "id": {
                    "type": "keyword"
                  }
                }
              },
              "managementAgent": {
                "type": "keyword"
              },
              "managementCertificateExpirationDate": {
                "type": "date"
              },
              "manufacturer": {
                "type": "keyword"
              },
              "meid": {
                "type": "keyword"
              },
              "mitreTechniques": {
                "type": "keyword"
              },
              "model": {
                "type": "keyword"
              },
              "notes": {
                "type": "keyword"
              },
              "operatingSystem": {
                "type": "keyword"
              },
              "osVersion": {
                "type": "keyword"
              },
              "partnerReportedThreatState": {
                "type": "keyword"
              },
              "phoneNumber": {
                "type": "keyword"
              },
              "physicalMemoryInBytes": {
                "type": "keyword"
              },
              "platform": {
                "type": "keyword"
              },
              "providerAlertId": {
                "type": "keyword"
              },
              "publisher": {
                "type": "keyword"
              },
              "relationship": {
                "type": "keyword"
              },
              "remediationStatus": {
                "type": "keyword"
              },
              "remoteAssistanceSessionErrorDetails": {
                "type": "keyword"
              },
              "remoteAssistanceSessionUrl": {
                "type": "keyword"
              },
              "requireUserEnrollmentApproval": {
                "type": "keyword"
              },
              "resolvedDateTime": {
                "type": "date"
              },
              "resource": {
                "type": "keyword"
              },
              "resources": {
                "type": "nested",
                "properties": {
                  "@odata": {
                    "properties": {
                      "type": {
                        "type": "keyword"
                      }
                    }
                  },
                  "auditResourceType": {
                    "type": "keyword"
                  },
                  "displayName": {
                    "type": "keyword"
                  },
                  "modifiedProperties": {
                    "type": "nested",
                    "properties": {
                      "@odata": {
                        "properties": {
                          "type": {
                            "type": "keyword"
                          }
                        }
                      },
                      "displayName": {
                        "type": "keyword"
                      },
                      "newValue": {
                        "type": "keyword"
                      },
                      "oldValue": {
                        "type": "keyword"
                      }
                    }
                  },
                  "resourceId": {
                    "type": "keyword"
                  },
                  "type": {
                    "type": "keyword"
                  }
                }
              },
              "roles": {
                "type": "keyword"
              },
              "serialNumber": {
                "type": "keyword"
              },
              "serviceSource": {
                "type": "keyword"
              },
              "severity": {
                "type": "keyword"
              },
              "sizeInByte": {
                "type": "keyword"
              },
              "status": {
                "type": "keyword"
              },
              "subscriberCarrier": {
                "type": "keyword"
              },
              "tenantId": {
                "type": "keyword"
              },
              "threatDisplayName": {
                "type": "keyword"
              },
              "threatFamilyName": {
                "type": "keyword"
              },
              "title": {
                "type": "keyword"
              },
              "totalStorageSpaceInBytes": {
                "type": "keyword"
              },
              "udid": {
                "type": "keyword"
              },
              "userDisplayName": {
                "type": "keyword"
              },
              "userId": {
                "type": "keyword"
              },
              "userPrincipalName": {
                "type": "keyword"
              },
              "verdict": {
                "type": "keyword"
              },
              "version": {
                "type": "keyword"
              },
              "wiFiMacAddress": {
                "type": "keyword"
              }
            }
          },
          "netinfo": {
            "properties": {
              "iface": {
                "properties": {
                  "adapter": {
                    "type": "keyword"
                  },
                  "ipv4": {
                    "properties": {
                      "address": {
                        "type": "keyword"
                      },
                      "broadcast": {
                        "type": "keyword"
                      },
                      "dhcp": {
                        "type": "keyword"
                      },
                      "gateway": {
                        "type": "keyword"
                      },
                      "metric": {
                        "type": "long"
                      },
                      "netmask": {
                        "type": "keyword"
                      }
                    }
                  },
                  "ipv6": {
                    "properties": {
                      "address": {
                        "type": "keyword"
                      },
                      "broadcast": {
                        "type": "keyword"
                      },
                      "dhcp": {
                        "type": "keyword"
                      },
                      "gateway": {
                        "type": "keyword"
                      },
                      "metric": {
                        "type": "long"
                      },
                      "netmask": {
                        "type": "keyword"
                      }
                    }
                  },
                  "mac": {
                    "type": "keyword"
                  },
                  "mtu": {
                    "type": "long"
                  },
                  "name": {
                    "type": "keyword"
                  },
                  "rx_bytes": {
                    "type": "long"
                  },
                  "rx_dropped": {
                    "type": "long"
                  },
                  "rx_errors": {
                    "type": "long"
                  },
                  "rx_packets": {
                    "type": "long"
                  },
                  "state": {
                    "type": "keyword"
                  },
                  "tx_bytes": {
                    "type": "long"
                  },
                  "tx_dropped": {
                    "type": "long"
                  },
                  "tx_errors": {
                    "type": "long"
                  },
                  "tx_packets": {
                    "type": "long"
                  },
                  "type": {
                    "type": "keyword"
                  }
                }
              }
            }
          },
          "office365": {
            "properties": {
              "Actor": {
                "properties": {
                  "ID": {
                    "type": "keyword"
                  }
                }
              },
              "ClientIP": {
                "type": "keyword"
              },
              "Operation": {
                "type": "keyword"
              },
              "ResultStatus": {
                "type": "keyword"
              },
              "Subscription": {
                "type": "keyword"
              },
              "UserId": {
                "type": "keyword"
              }
            }
          },
          "os": {
            "properties": {
              "architecture": {
                "type": "keyword"
              },
              "build": {
                "type": "keyword"
              },
              "codename": {
                "type": "keyword"
              },
              "display_version": {
                "type": "keyword"
              },
              "hostname": {
                "type": "keyword"
              },
              "major": {
                "type": "keyword"
              },
              "minor": {
                "type": "keyword"
              },
              "name": {
                "type": "keyword"
              },
              "patch": {
                "type": "keyword"
              },
              "platform": {
                "type": "keyword"
              },
              "release": {
                "type": "keyword"
              },
              "release_version": {
                "type": "keyword"
              },
              "sysname": {
                "type": "keyword"
              },
              "version": {
                "type": "keyword"
              }
            }
          },
          "oscap": {
            "properties": {
              "check": {
                "properties": {
                  "description": {
                    "type": "text"
                  },
                  "id": {
                    "type": "keyword"
                  },
                  "identifiers": {
                    "type": "text"
                  },
                  "oval": {
                    "properties": {
                      "id": {
                        "type": "keyword"
                      }
                    }
                  },
                  "rationale": {
                    "type": "text"
                  },
                  "references": {
                    "type": "text"
                  },
                  "result": {
                    "type": "keyword"
                  },
                  "severity": {
                    "type": "keyword"
                  },
                  "title": {
                    "type": "keyword"
                  }
                }
              },
              "scan": {
                "properties": {
                  "benchmark": {
                    "properties": {
                      "id": {
                        "type": "keyword"
                      }
                    }
                  },
                  "content": {
                    "type": "keyword"
                  },
                  "id": {
                    "type": "keyword"
                  },
                  "profile": {
                    "properties": {
                      "id": {
                        "type": "keyword"
                      },
                      "title": {
                        "type": "keyword"
                      }
                    }
                  },
                  "return_code": {
                    "type": "long"
                  },
                  "score": {
                    "type": "double"
                  }
                }
              }
            }
          },
          "osquery": {
            "properties": {
              "action": {
                "type": "keyword"
              },
              "calendarTime": {
                "type": "keyword"
              },
              "name": {
                "type": "keyword"
              },
              "pack": {
                "type": "keyword"
              }
            }
          },
          "package": {
            "type": "keyword"
          },
          "parameters": {
            "properties": {
              "extra_args": {
                "type": "keyword"
              }
            }
          },
          "port": {
            "properties": {
              "inode": {
                "type": "long"
              },
              "local_ip": {
                "type": "ip"
              },
              "local_port": {
                "type": "long"
              },
              "pid": {
                "type": "long"
              },
              "process": {
                "type": "keyword"
              },
              "protocol": {
                "type": "keyword"
              },
              "remote_ip": {
                "type": "ip"
              },
              "remote_port": {
                "type": "long"
              },
              "rx_queue": {
                "type": "long"
              },
              "state": {
                "type": "keyword"
              },
              "tx_queue": {
                "type": "long"
              }
            }
          },
          "process": {
            "properties": {
              "args": {
                "type": "keyword"
              },
              "cmd": {
                "type": "keyword"
              },
              "egroup": {
                "type": "keyword"
              },
              "euser": {
                "type": "keyword"
              },
              "fgroup": {
                "type": "keyword"
              },
              "name": {
                "type": "keyword"
              },
              "nice": {
                "type": "long"
              },
              "nlwp": {
                "type": "long"
              },
              "pgrp": {
                "type": "long"
              },
              "pid": {
                "type": "long"
              },
              "ppid": {
                "type": "long"
              },
              "priority": {
                "type": "long"
              },
              "processor": {
                "type": "long"
              },
              "resident": {
                "type": "long"
              },
              "rgroup": {
                "type": "keyword"
              },
              "ruser": {
                "type": "keyword"
              },
              "session": {
                "type": "long"
              },
              "sgroup": {
                "type": "keyword"
              },
              "share": {
                "type": "long"
              },
              "size": {
                "type": "long"
              },
              "start_time": {
                "type": "long"
              },
              "state": {
                "type": "keyword"
              },
              "stime": {
                "type": "long"
              },
              "suser": {
                "type": "keyword"
              },
              "tgid": {
                "type": "long"
              },
              "tty": {
                "type": "long"
              },
              "utime": {
                "type": "long"
              },
              "vm_size": {
                "type": "long"
              }
            }
          },
          "program": {
            "properties": {
              "architecture": {
                "type": "keyword"
              },
              "description": {
                "type": "keyword"
              },
              "format": {
                "type": "keyword"
              },
              "install_time": {
                "type": "keyword"
              },
              "location": {
                "type": "keyword"
              },
              "multiarch": {
                "type": "keyword"
              },
              "name": {
                "type": "keyword"
              },
              "priority": {
                "type": "keyword"
              },
              "section": {
                "type": "keyword"
              },
              "size": {
                "type": "long"
              },
              "source": {
                "type": "keyword"
              },
              "vendor": {
                "type": "keyword"
              },
              "version": {
                "type": "keyword"
              }
            }
          },
          "protocol": {
            "type": "keyword"
          },
          "pwd": {
            "type": "keyword"
          },
          "sca": {
            "properties": {
              "check": {
                "properties": {
                  "command": {
                    "type": "keyword"
                  },
                  "compliance": {
                    "properties": {
                      "cis": {
                        "type": "keyword"
                      },
                      "cis_csc": {
                        "type": "keyword"
                      },
                      "cis_csc_v7": {
                        "type": "keyword"
                      },
                      "cis_csc_v8": {
                        "type": "keyword"
                      },
                      "cmmc_v2": {
                        "properties": {
                          "0": {
                            "type": "keyword"
                          }
                        }
                      },
                      "hipaa": {
                        "type": "keyword"
                      },
                      "iso_27001-2013": {
                        "type": "keyword"
                      },
                      "mitre_mitigations": {
                        "type": "keyword"
                      },
                      "mitre_tactics": {
                        "type": "keyword"
                      },
                      "mitre_techniques": {
                        "type": "keyword"
                      },
                      "nist_800_53": {
                        "type": "keyword"
                      },
                      "nist_sp_800-53": {
                        "type": "keyword"
                      },
                      "pci_dss": {
                        "type": "keyword"
                      },
                      "pci_dss_v3": {
                        "properties": {
                          "2": {
                            "properties": {
                              "1": {
                                "type": "keyword"
                              }
                            }
                          }
                        }
                      },
                      "pci_dss_v4": {
                        "properties": {
                          "0": {
                            "type": "keyword"
                          }
                        }
                      },
                      "soc_2": {
                        "type": "keyword"
                      }
                    }
                  },
                  "description": {
                    "type": "keyword"
                  },
                  "directory": {
                    "type": "keyword"
                  },
                  "file": {
                    "type": "keyword"
                  },
                  "id": {
                    "type": "keyword"
                  },
                  "previous_result": {
                    "type": "keyword"
                  },
                  "process": {
                    "type": "keyword"
                  },
                  "rationale": {
                    "type": "keyword"
                  },
                  "reason": {
                    "type": "keyword"
                  },
                  "references": {
                    "type": "keyword"
                  },
                  "registry": {
                    "type": "keyword"
                  },
                  "remediation": {
                    "type": "keyword"
                  },
                  "result": {
                    "type": "keyword"
                  },
                  "title": {
                    "type": "keyword"
                  }
                }
              },
              "description": {
                "type": "keyword"
              },
              "failed": {
                "type": "integer"
              },
              "file": {
                "type": "keyword"
              },
              "invalid": {
                "type": "keyword"
              },
              "name": {
                "type": "keyword"
              },
              "passed": {
                "type": "integer"
              },
              "policy": {
                "type": "keyword"
              },
              "policy_id": {
                "type": "keyword"
              },
              "scan_id": {
                "type": "keyword"
              },
              "score": {
                "type": "long"
              },
              "total_checks": {
                "type": "keyword"
              },
              "type": {
                "type": "keyword"
              }
            }
          },
          "scan_id": {
            "type": "keyword"
          },
          "shell": {
            "type": "keyword"
          },
          "srcip": {
            "type": "keyword"
          },
          "srcport": {
            "type": "keyword"
          },
          "srcuser": {
            "type": "keyword"
          },
          "status": {
            "type": "keyword"
          },
          "system_name": {
            "type": "keyword"
          },
          "timestamp": {
            "type": "date"
          },
          "title": {
            "type": "keyword"
          },
          "tty": {
            "type": "keyword"
          },
          "type": {
            "type": "keyword"
          },
          "uid": {
            "type": "keyword"
          },
          "url": {
            "type": "keyword"
          },
          "version": {
            "type": "keyword"
          },
          "virustotal": {
            "properties": {
              "description": {
                "type": "keyword"
              },
              "error": {
                "type": "keyword"
              },
              "found": {
                "type": "keyword"
              },
              "malicious": {
                "type": "keyword"
              },
              "permalink": {
                "type": "keyword"
              },
              "positives": {
                "type": "keyword"
              },
              "scan_date": {
                "type": "keyword"
              },
              "sha1": {
                "type": "keyword"
              },
              "source": {
                "properties": {
                  "alert_id": {
                    "type": "keyword"
                  },
                  "file": {
                    "type": "keyword"
                  },
                  "md5": {
                    "type": "keyword"
                  },
                  "sha1": {
                    "type": "keyword"
                  }
                }
              },
              "total": {
                "type": "keyword"
              }
            }
          },
          "vulnerability": {
            "properties": {
              "assigner": {
                "type": "keyword"
              },
              "cve": {
                "type": "keyword"
              },
              "cve_version": {
                "type": "keyword"
              },
              "cvss": {
                "properties": {
                  "cvss2": {
                    "properties": {
                      "base_score": {
                        "type": "keyword"
                      },
                      "exploitability_score": {
                        "type": "keyword"
                      },
                      "impact_score": {
                        "type": "keyword"
                      },
                      "vector": {
                        "properties": {
                          "access_complexity": {
                            "type": "keyword"
                          },
                          "attack_vector": {
                            "type": "keyword"
                          },
                          "authentication": {
                            "type": "keyword"
                          },
                          "availability": {
                            "type": "keyword"
                          },
                          "confidentiality_impact": {
                            "type": "keyword"
                          },
                          "integrity_impact": {
                            "type": "keyword"
                          },
                          "privileges_required": {
                            "type": "keyword"
                          },
                          "scope": {
                            "type": "keyword"
                          },
                          "user_interaction": {
                            "type": "keyword"
                          }
                        }
                      }
                    }
                  },
                  "cvss3": {
                    "properties": {
                      "base_score": {
                        "type": "keyword"
                      },
                      "exploitability_score": {
                        "type": "keyword"
                      },
                      "impact_score": {
                        "type": "keyword"
                      },
                      "vector": {
                        "properties": {
                          "access_complexity": {
                            "type": "keyword"
                          },
                          "attack_vector": {
                            "type": "keyword"
                          },
                          "authentication": {
                            "type": "keyword"
                          },
                          "availability": {
                            "type": "keyword"
                          },
                          "confidentiality_impact": {
                            "type": "keyword"
                          },
                          "integrity_impact": {
                            "type": "keyword"
                          },
                          "privileges_required": {
                            "type": "keyword"
                          },
                          "scope": {
                            "type": "keyword"
                          },
                          "user_interaction": {
                            "type": "keyword"
                          }
                        }
                      }
                    }
                  }
                }
              },
              "cwe_reference": {
                "type": "keyword"
              },
              "package": {
                "properties": {
                  "architecture": {
                    "type": "keyword"
                  },
                  "condition": {
                    "type": "keyword"
                  },
                  "generated_cpe": {
                    "type": "keyword"
                  },
                  "name": {
                    "type": "keyword"
                  },
                  "source": {
                    "type": "keyword"
                  },
                  "version": {
                    "type": "keyword"
                  }
                }
              },
              "published": {
                "type": "date"
              },
              "rationale": {
                "type": "keyword"
              },
              "reference": {
                "type": "keyword"
              },
              "severity": {
                "type": "keyword"
              },
              "status": {
                "type": "keyword"
              },
              "title": {
                "type": "keyword"
              },
              "updated": {
                "type": "date"
              }
            }
          }
        }
      },
      "decoder": {
        "properties": {
          "accumulate": {
            "type": "long"
          },
          "fts": {
            "type": "long"
          },
          "ftscomment": {
            "type": "keyword"
          },
          "name": {
            "type": "keyword"
          },
          "parent": {
            "type": "keyword"
          }
        }
      },
      "full_log": {
        "type": "text"
      },
      "host": {
        "type": "keyword"
      },
      "id": {
        "type": "keyword"
      },
      "input": {
        "properties": {
          "type": {
            "type": "keyword"
          }
        }
      },
      "location": {
        "type": "keyword"
      },
      "manager": {
        "properties": {
          "name": {
            "type": "keyword"
          }
        }
      },
      "message": {
        "type": "text"
      },
      "offset": {
        "type": "keyword"
      },
      "predecoder": {
        "properties": {
          "hostname": {
            "type": "keyword"
          },
          "program_name": {
            "type": "keyword"
          },
          "timestamp": {
            "type": "keyword"
          }
        }
      },
      "previous_log": {
        "type": "text"
      },
      "previous_output": {
        "type": "keyword"
      },
      "program_name": {
        "type": "keyword"
      },
      "rule": {
        "properties": {
          "cis": {
            "type": "keyword"
          },
          "cis_csc_v7": {
            "type": "keyword"
          },
          "cis_csc_v8": {
            "type": "keyword"
          },
          "cve": {
            "type": "keyword"
          },
          "description": {
            "type": "keyword"
          },
          "firedtimes": {
            "type": "long"
          },
          "frequency": {
            "type": "long"
          },
          "gdpr": {
            "type": "keyword"
          },
          "gpg13": {
            "type": "keyword"
          },
          "dpdp": {
            "type": "keyword"
          },
          "cert": {
            "type": "keyword"
          },
          "groups": {
            "type": "keyword"
          },
          "hipaa": {
            "type": "keyword"
          },
          "id": {
            "type": "keyword"
          },
          "info": {
            "type": "keyword"
          },
          "iso_27001-2013": {
            "type": "keyword"
          },
          "level": {
            "type": "long"
          },
          "mail": {
            "type": "boolean"
          },
          "mitre": {
            "properties": {
              "id": {
                "type": "keyword"
              },
              "tactic": {
                "type": "keyword"
              },
              "technique": {
                "type": "keyword"
              }
            }
          },
          "mitre_mitigations": {
            "type": "keyword"
          },
          "mitre_tactics": {
            "type": "keyword"
          },
          "mitre_techniques": {
            "type": "keyword"
          },
          "nist_800_53": {
            "type": "keyword"
          },
          "nist_sp_800-53": {
            "type": "keyword"
          },
          "pci_dss": {
            "type": "keyword"
          },
          "soc_2": {
            "type": "keyword"
          },
          "tsc": {
            "type": "keyword"
          }
        }
      },
      "syscheck": {
        "properties": {
          "audit": {
            "properties": {
              "effective_user": {
                "properties": {
                  "id": {
                    "type": "keyword"
                  },
                  "name": {
                    "type": "keyword"
                  }
                }
              },
              "group": {
                "properties": {
                  "id": {
                    "type": "keyword"
                  },
                  "name": {
                    "type": "keyword"
                  }
                }
              },
              "login_user": {
                "properties": {
                  "id": {
                    "type": "keyword"
                  },
                  "name": {
                    "type": "keyword"
                  }
                }
              },
              "process": {
                "properties": {
                  "id": {
                    "type": "keyword"
                  },
                  "name": {
                    "type": "keyword"
                  },
                  "ppid": {
                    "type": "keyword"
                  }
                }
              },
              "user": {
                "properties": {
                  "id": {
                    "type": "keyword"
                  },
                  "name": {
                    "type": "keyword"
                  }
                }
              }
            }
          },
          "changed_attributes": {
            "type": "keyword"
          },
          "diff": {
            "type": "keyword"
          },
          "event": {
            "type": "keyword"
          },
          "gid_after": {
            "type": "keyword"
          },
          "gid_before": {
            "type": "keyword"
          },
          "gname_after": {
            "type": "keyword"
          },
          "gname_before": {
            "type": "keyword"
          },
          "hard_links": {
            "type": "keyword"
          },
          "inode_after": {
            "type": "keyword"
          },
          "inode_before": {
            "type": "keyword"
          },
          "md5_after": {
            "type": "keyword"
          },
          "md5_before": {
            "type": "keyword"
          },
          "mode": {
            "type": "keyword"
          },
          "mtime_after": {
            "type": "date",
            "format": "date_optional_time"
          },
          "mtime_before": {
            "type": "date",
            "format": "date_optional_time"
          },
          "path": {
            "type": "keyword"
          },
          "perm_after": {
            "type": "keyword"
          },
          "perm_before": {
            "type": "keyword"
          },
          "sha1_after": {
            "type": "keyword"
          },
          "sha1_before": {
            "type": "keyword"
          },
          "sha256_after": {
            "type": "keyword"
          },
          "sha256_before": {
            "type": "keyword"
          },
          "size_after": {
            "type": "long"
          },
          "size_before": {
            "type": "long"
          },
          "tags": {
            "type": "keyword"
          },
          "uid_after": {
            "type": "keyword"
          },
          "uid_before": {
            "type": "keyword"
          },
          "uname_after": {
            "type": "keyword"
          },
          "uname_before": {
            "type": "keyword"
          }
        }
      },
      "timestamp": {
        "type": "date",
        "format": "date_optional_time||epoch_millis"
      },
      "title": {
        "type": "keyword"
      },
      "type": {
        "type": "text"
      }
    }
  }
]