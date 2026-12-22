const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'Asia/Dubai' });

export const lastChecked = value => value ? 'Last checked ' + dateFormat.format(new Date(value)) : 'Never checked';
