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
import java.util.Collection;
import java.util.Collections;
import org.apache.guacamole.form.EmailField;
import org.apache.guacamole.form.Form;
import org.apache.guacamole.form.TextField;
import org.apache.guacamole.net.auth.User;

/**
 * LDAP users expose the same standard Guacamole profile attributes as JDBC users
 * so REST responses are not stripped by {@code filterAttributes()}.
 */
public final class LDAPUserProfileAttributes {

    public static final Form PROFILE = new Form("profile", Arrays.asList(
            new TextField(User.Attribute.FULL_NAME),
            new EmailField(User.Attribute.EMAIL_ADDRESS),
            new TextField(User.Attribute.ORGANIZATION),
            new TextField(User.Attribute.ORGANIZATIONAL_ROLE)
    ));

    public static final Collection<Form> USER_ATTRIBUTES =
            Collections.unmodifiableCollection(Collections.singletonList(PROFILE));

    private LDAPUserProfileAttributes() {
    }

}