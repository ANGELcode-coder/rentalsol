export function sandboxInitiate({ provider, reference, phone }) {
  return {
    simulated: true,
    status: 'pending',
    externalId: `SIM-${String(provider).toUpperCase()}-${Date.now()}`,
    providerReference: reference,
    paymentUrl: '',
    instructions: {
      en: `Approve the Mobile Money prompt on ${phone}. Sandbox mode is on, so no live debit is sent.`,
      fr: `Validez l'invite Mobile Money sur ${phone}. Le mode bac à sable est actif : aucun débit réel n'est envoyé.`
    }
  };
}

export function sandboxLookup() {
  return { simulated: true, status: 'pending' };
}
