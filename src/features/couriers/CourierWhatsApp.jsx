// Open a chat only. Copying and sending the order message remain separate admin actions.
export default function CourierWhatsApp({ courier }) {
  const phone = courier?.whatsappNumber || courier?.phoneNumber;
  if (!courier?.isActive || !/^\+[1-9]\d{7,14}$/.test(phone)) return null;
  return <a className="inline-flex min-h-11 items-center text-[13px] font-semibold text-emerald-800 underline underline-offset-4"
    href={'https://wa.me/' + phone.slice(1)} target="_blank" rel="noopener noreferrer"
    aria-label={'WhatsApp ' + courier.name}>WhatsApp</a>;
}
