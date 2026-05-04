import * as yup from 'yup';
import { nameField } from './fieldSchemas';

const parseDateTime = (value) => {
  if (!value) return null;

  const [date, time] = value.split(' ');
  if (!date || !time) return null;

  const [dd, mm, yyyy] = date.split('-');
  if (!dd || !mm || !yyyy) return null;

  const parsed = new Date(`${yyyy}-${mm}-${dd}T${time}`);
  return isNaN(parsed.getTime()) ? null : parsed;
};

export const assetFilterValidation = yup.object().shape({
  name: nameField,

  date_start: yup
    .string()
    .required('Start date is required'),

  date_expired: yup
    .string()
    .required('End date is required')
    .test(
      'end-after-start',
      'End date cannot be before start date',
      function (endValue) {
        const { date_start } = this.parent;

        const start = parseDateTime(date_start);
        const end = parseDateTime(endValue);

        if (!start || !end) return true;

        return end.getTime() >= start.getTime();
      }
    ),
});

export const validateAssetFilter = async (values) => {
  try {
    await assetFilterValidation.validate(values, { abortEarly: false });
    return { isValid: true, errors: {} };
  } catch (error) {
    const errors = {};
    error.inner?.forEach((err) => {
      errors[err.path] = err.message;
    });
    return { isValid: false, errors };
  }
};
