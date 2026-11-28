/*
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */
package org.apache.guacamole.auth.ldap.user;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.apache.directory.api.ldap.model.entry.Attribute;
import org.apache.directory.api.ldap.model.entry.Entry;
import org.apache.directory.api.ldap.model.exception.LdapInvalidAttributeValueException;
import org.apache.guacamole.net.auth.User;

/**
 * Builds guac-full-name, guac-email-address, guac-organization (and optional
 * guac-organizational-role) from LDAP user entries.
 */
public final class GuacamoleProfileAttributeMapper {

    /**
     * AD / LDAP attributes fetched when ldap-user-attributes is not overridden.
     */
    public static final List<String> DEFAULT_LDAP_PROFILE_ATTRIBUTES = Collections.unmodifiableList(
            Arrays.asList(
                    "mail",
                    "userPrincipalName",
                    "displayName",
                    "cn",
                    "givenName",
                    "sn",
                    "company",
                    "o",
                    "department",
                    "title",
                    "name",
                    "physicalDeliveryOfficeName",
                    "division"
            )
    );

    private GuacamoleProfileAttributeMapper() {
    }

    private static String firstNonBlank(String... values) {
        if (values == null) {
            return null;
        }
        for (String value : values) {
            if (value != null) {
                String trimmed = value.trim();
                if (!trimmed.isEmpty()) {
                    return trimmed;
                }
            }
        }
        return null;
    }

    private static String attributeValue(Entry entry, String name) {
        if (entry == null || name == null) {
            return null;
        }
        Attribute attribute = entry.get(name);
        if (attribute == null) {
            return null;
        }
        try {
            return attribute.getString();
        }
        catch (LdapInvalidAttributeValueException e) {
            return null;
        }
    }

    private static boolean looksLikeEmail(String value) {
        if (value == null) {
            return false;
        }
        int at = value.indexOf('@');
        return at > 0 && at < value.length() - 1;
    }

    /**
     * @param entry LDAP user entry (must include profile attributes in the search).
     * @return Guacamole standard user attributes, omitting empty values.
     */
    public static Map<String, String> fromLdapEntry(Entry entry) {
        return fromLdapEntry(entry, null);
    }

    public static Map<String, String> fromLdapEntry(Entry entry, String username) {
        if (entry == null) {
            return Collections.emptyMap();
        }

        String mail = attributeValue(entry, "mail");
        String upn = attributeValue(entry, "userPrincipalName");
        String email = firstNonBlank(mail, looksLikeEmail(upn) ? upn : null);

        String displayName = attributeValue(entry, "displayName");
        String cn = attributeValue(entry, "cn");
        String name = attributeValue(entry, "name");
        String givenName = attributeValue(entry, "givenName");
        String sn = attributeValue(entry, "sn");
        String combinedName = (givenName != null && sn != null)
                ? (givenName.trim() + " " + sn.trim()).trim()
                : null;
        String fullName = firstNonBlank(displayName, name, cn, combinedName, username);

        String company = attributeValue(entry, "company");
        String organizationName = attributeValue(entry, "o");
        String department = attributeValue(entry, "department");
        String division = attributeValue(entry, "division");
        String office = attributeValue(entry, "physicalDeliveryOfficeName");
        String organization = firstNonBlank(company, organizationName, department, division, office);

        String role = attributeValue(entry, "title");

        Map<String, String> attributes = new HashMap<>();
        if (fullName != null) {
            attributes.put(User.Attribute.FULL_NAME, fullName);
        }
        if (email != null) {
            attributes.put(User.Attribute.EMAIL_ADDRESS, email);
        }
        if (organization != null) {
            attributes.put(User.Attribute.ORGANIZATION, organization);
        }
        if (role != null) {
            attributes.put(User.Attribute.ORGANIZATIONAL_ROLE, role);
        }

        return attributes.isEmpty()
                ? Collections.emptyMap()
                : Collections.unmodifiableMap(attributes);
    }

}