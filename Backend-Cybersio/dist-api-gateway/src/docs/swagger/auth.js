/**
 * @openapi
 * /api/auth/roles:
 *   get:
 *     tags: [Authentication]
 *     summary: List all roles
 *     security: []
 *     responses:
 *       200:
 *         description: Role list
 *
 * /api/auth/users:
 *   get:
 *     tags: [Authentication]
 *     summary: List all users
 *     security: []
 *     responses:
 *       200:
 *         description: User list
 *
 * /api/auth/users/by-username/{username}:
 *   get:
 *     tags: [Authentication]
 *     summary: Get user by username
 *     security: []
 *     parameters:
 *       - in: path
 *         name: username
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: User basic info
 *   put:
 *     tags: [Authentication]
 *     summary: Update user password by username
 *     security: []
 *     parameters:
 *       - in: path
 *         name: username
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [password]
 *             properties:
 *               password:
 *                 type: string
 *                 minLength: 8
 *     responses:
 *       200:
 *         description: Password updated
 *
 * /api/auth/ldap-providers:
 *   get:
 *     tags: [Authentication]
 *     summary: LDAP providers for login dropdown
 *     security: []
 *     responses:
 *       200:
 *         description: Provider list
 *
 * /api/auth/ldap-status:
 *   get:
 *     tags: [Authentication]
 *     summary: LDAP configuration status
 *     security: []
 *     responses:
 *       200:
 *         description: LDAP status
 *
 * /api/auth/register:
 *   post:
 *     tags: [Authentication]
 *     summary: Register a new user
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [username, email, password, first_name, last_name]
 *             properties:
 *               username: { type: string }
 *               email: { type: string, format: email }
 *               password: { type: string, minLength: 6 }
 *               first_name: { type: string }
 *               last_name: { type: string }
 *               user_contact: { type: string }
 *               user_active_status: { type: boolean }
 *               groups: { type: array, items: { type: string } }
 *               roles: { type: array, items: { type: string } }
 *     responses:
 *       201:
 *         description: User created
 *       403:
 *         description: License limit exceeded
 *
 * /api/auth/login:
 *   post:
 *     tags: [Authentication]
 *     summary: User login (local or LDAP)
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [password]
 *             properties:
 *               username: { type: string }
 *               email: { type: string, format: email }
 *               password: { type: string }
 *               useLdap: { type: boolean, default: false }
 *               ldapProviderId: { type: string }
 *               guacTotp: { type: string }
 *     responses:
 *       200:
 *         description: Login successful with tokens
 *       401:
 *         description: Invalid credentials
 *
 * /api/auth/logout:
 *   post:
 *     tags: [Authentication]
 *     summary: Revoke current session
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Logout successful
 *
 * /api/auth/refresh-token:
 *   post:
 *     tags: [Authentication]
 *     summary: Refresh access token
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token]
 *             properties:
 *               token: { type: string, description: Refresh token }
 *     responses:
 *       200:
 *         description: New tokens issued
 *
 * /api/auth/change-password:
 *   post:
 *     tags: [Authentication]
 *     summary: Change password for authenticated user
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [currentPassword, newPassword]
 *             properties:
 *               currentPassword: { type: string }
 *               newPassword: { type: string }
 *     responses:
 *       200:
 *         description: Password changed
 *
 * /api/auth/current-user:
 *   get:
 *     tags: [Authentication]
 *     summary: Get current authenticated user profile
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Current user
 *
 * /api/auth/{userId}:
 *   put:
 *     tags: [Authentication]
 *     summary: Update user by ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: User updated
 *   delete:
 *     tags: [Authentication]
 *     summary: Delete user by ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: User deleted
 *
 * /api/auth/{userId}/status:
 *   patch:
 *     tags: [Authentication]
 *     summary: Update user active status
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               user_active_status: { type: boolean }
 *     responses:
 *       200:
 *         description: Status updated
 *
 * /api/auth/sso/tbiam/realms:
 *   get:
 *     tags: [Authentication]
 *     summary: List Keycloak realms (auth mount)
 *     security: []
 *     responses:
 *       200:
 *         description: Realm list
 *
 * /api/auth/sso/tbiam/login-url:
 *   get:
 *     tags: [Authentication]
 *     summary: Build Keycloak login URL (GET)
 *     security: []
 *     responses:
 *       200:
 *         description: Login URL
 *   post:
 *     tags: [Authentication]
 *     summary: Build Keycloak login URL (POST)
 *     security: []
 *     responses:
 *       200:
 *         description: Login URL
 *
 * /api/auth/sso/tbiam/callback:
 *   get:
 *     tags: [Authentication]
 *     summary: SSO OAuth callback (GET)
 *     security: []
 *     responses:
 *       200:
 *         description: Callback handled
 *   post:
 *     tags: [Authentication]
 *     summary: SSO OAuth callback (POST)
 *     security: []
 *     responses:
 *       200:
 *         description: Callback handled
 *
 * /api/auth/sso/tbiam/complete:
 *   get:
 *     tags: [Authentication]
 *     summary: Complete SSO session (GET)
 *     security: []
 *     responses:
 *       200:
 *         description: Session completed
 *   post:
 *     tags: [Authentication]
 *     summary: Complete SSO session (POST)
 *     security: []
 *     responses:
 *       200:
 *         description: Session completed
 *
 * /api/auth/sso/tbiam/refresh:
 *   post:
 *     tags: [Authentication]
 *     summary: Refresh SSO tokens
 *     security: []
 *     responses:
 *       200:
 *         description: Tokens refreshed
 *
 * /api/auth/sso/tbiam/logout-url:
 *   get:
 *     tags: [Authentication]
 *     summary: Build SSO logout URL (GET)
 *     security: []
 *     responses:
 *       200:
 *         description: Logout URL
 *   post:
 *     tags: [Authentication]
 *     summary: Build SSO logout URL (POST)
 *     security: []
 *     responses:
 *       200:
 *         description: Logout URL
 *
 * /api/auth/sso/tbiam/logout:
 *   post:
 *     tags: [Authentication]
 *     summary: SSO logout
 *     security: []
 *     responses:
 *       200:
 *         description: Logged out
 *
 * /api/auth/sso/tbiam/ropc:
 *   post:
 *     tags: [Authentication]
 *     summary: Keycloak resource-owner password credentials login
 *     security: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               username: { type: string }
 *               password: { type: string }
 *               realm: { type: string }
 *     responses:
 *       200:
 *         description: Login successful
 */
