export const toReportFilePayload = (attachment) => {
    if (!attachment?.buffer || !attachment?.filename) return undefined;
    return {
        filename: attachment.filename,
        contentType: attachment.contentType || 'application/octet-stream',
        content: Buffer.from(attachment.buffer).toString('base64'),
    };
};
