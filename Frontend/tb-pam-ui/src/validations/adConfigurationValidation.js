import * as yup from "yup";

const adConfigFields = {
  ldapHostname: yup.string().trim().required("LDAP Host is required"),
  ldapPort: yup
    .number()
    .typeError("LDAP Port must be a number")
    .required("LDAP Port is required")
    .min(1, "Port must be between 1 and 65535")
    .max(65535, "Port must be between 1 and 65535"),
  ldapEncryptionMethod: yup
    .string()
    .oneOf(["none", "ssl", "starttls"], "Encryption must be none, ssl, or starttls")
    .required("Encryption is required"),
  ldapSearchBindDn: yup.string().trim().required("Bind DN is required"),
  ldapUserBaseDn: yup.string().trim().required("User Base DN is required"),
  ldapUsernameAttribute: yup.string().trim().required("Username Attribute is required"),
  ldapUserSearchScope: yup
    .string()
    .oneOf(["subtree", "one", "base"], "User Search Scope must be subtree, one, or base")
    .required("User Search Scope is required"),
  ldapUserSearchFilter: yup.string().trim().required("User Search Filter is required"),
  ldapGroupBaseDn: yup.string().trim().required("Group Base DN is required"),
  ldapGroupSearchFilter: yup.string().trim().required("Group Search Filter is required"),
  ldapGroupNameAttribute: yup.string().trim().required("Group Name Attribute is required"),
  ldapMemberAttribute: yup.string().trim().required("Member Attribute is required"),
};

export const createAdConfigurationSchema = yup.object().shape({
  name: yup.string().trim().required("Name is required"),
  ...adConfigFields,
  ldapSearchBindPassword: yup.string().trim().required("Bind Password is required"),
});

export const updateAdConfigurationSchema = yup.object().shape({
  name: yup.string().trim().required("Name is required"),
  ...adConfigFields,
  ldapSearchBindPassword: yup.string().trim(),
});

export const validateAdConfigurationForm = async (data, isEdit = false) => {
  const schema = isEdit ? updateAdConfigurationSchema : createAdConfigurationSchema;

  try {
    await schema.validate(data, { abortEarly: false });
    return { isValid: true, errors: {} };
  } catch (error) {
    const errors = {};
    if (error.inner) {
      error.inner.forEach((err) => {
        errors[err.path] = err.message;
      });
    }
    return { isValid: false, errors };
  }
};
