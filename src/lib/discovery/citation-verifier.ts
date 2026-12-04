import {
  bestWindowTokenSimilarity,
  normaliseCitationText,
  quoteMentionsCompany,
  quoteMentionsTitle,
} from './citation-text';
import type { DiscoveryCandidate } from './schema';

export interface VerifiedCitationResult {
  url: string;
  quote: string;
  fetchedAt: string;
  verified: boolean;
  similarity: number;
  verificationMethod:
    | 'exact_normalized'
    | 'fuzzy_token_set_0.90'
    | 'rejected_length'
    | 'rejected_not_found';
}

export interface VerifiedLeadCitation {
  subject: 'company' | 'person' | 'signal';
  sourceId: string;
  url: string;
  quote: string;
  verified: true;
  verificationMethod: string;
  verifiedAt: string;
}

export interface SourceLookupEntry {
  id: string;
  url: string;
  text: string;
  fetchedAt: string;
}

export type CandidateVerificationOutcome =
  | {
      accepted: true;
      candidate: DiscoveryCandidate;
      citations: VerifiedLeadCitation[];
      droppedPersonReason?: string;
      droppedSignalReason?: string;
    }
  | {
      accepted: false;
      company: string;
      rejectionReason: string;
    };

export function verifyCitation(args: {
  quote: string;
  sourceText: string;
  url: string;
  fetchedAt: string;
}): VerifiedCitationResult {
  const trimmed = args.quote.trim();
  if (trimmed.length < 8 || trimmed.length > 400) {
    return {
      url: args.url,
      quote: trimmed,
      fetchedAt: args.fetchedAt,
      verified: false,
      similarity: 0,
      verificationMethod: 'rejected_length',
    };
  }

  const normQuote = normaliseCitationText(trimmed);
  const normSource = normaliseCitationText(args.sourceText);
  if (!normQuote || !normSource) {
    return {
      url: args.url,
      quote: trimmed,
      fetchedAt: args.fetchedAt,
      verified: false,
      similarity: 0,
      verificationMethod: 'rejected_not_found',
    };
  }

  if (normSource.includes(normQuote)) {
    return {
      url: args.url,
      quote: trimmed,
      fetchedAt: args.fetchedAt,
      verified: true,
      similarity: 1,
      verificationMethod: 'exact_normalized',
    };
  }

  const similarity = Number(bestWindowTokenSimilarity(normQuote, normSource).toFixed(4));
  if (similarity >= 0.9) {
    return {
      url: args.url,
      quote: trimmed,
      fetchedAt: args.fetchedAt,
      verified: true,
      similarity,
      verificationMethod: 'fuzzy_token_set_0.90',
    };
  }

  return {
    url: args.url,
    quote: trimmed,
    fetchedAt: args.fetchedAt,
    verified: false,
    similarity,
    verificationMethod: 'rejected_not_found',
  };
}

export function verifyCandidateCitations(args: {
  candidate: DiscoveryCandidate;
  sourcesByUrl: Map<string, SourceLookupEntry>;
}): CandidateVerificationOutcome {
  const { candidate, sourcesByUrl } = args;
  const companySource = sourcesByUrl.get(candidate.company_source_url);
  if (!companySource) {
    return {
      accepted: false,
      company: candidate.company,
      rejectionReason: 'Company source URL not found in fetched sources',
    };
  }

  const compRes = verifyCitation({
    quote: candidate.company_quote,
    sourceText: companySource.text,
    url: companySource.url,
    fetchedAt: companySource.fetchedAt,
  });
  if (!compRes.verified) {
    return {
      accepted: false,
      company: candidate.company,
      rejectionReason: `Company citation failed (${compRes.verificationMethod})`,
    };
  }
  if (!quoteMentionsCompany(candidate.company_quote, candidate.company)) {
    return {
      accepted: false,
      company: candidate.company,
      rejectionReason: 'Company citation quote does not mention company name',
    };
  }

  const nowIso = new Date().toISOString();
  const citations: VerifiedLeadCitation[] = [
    {
      subject: 'company',
      sourceId: companySource.id,
      url: companySource.url,
      quote: compRes.quote,
      verified: true,
      verificationMethod: compRes.verificationMethod,
      verifiedAt: nowIso,
    },
  ];

  let verifiedPerson = candidate.person;
  let droppedPersonReason: string | undefined;
  if (verifiedPerson) {
    const pSource = sourcesByUrl.get(verifiedPerson.person_source_url);
    const pRes = pSource
      ? verifyCitation({
          quote: verifiedPerson.person_quote,
          sourceText: pSource.text,
          url: pSource.url,
          fetchedAt: pSource.fetchedAt,
        })
      : null;
    if (!pSource || !pRes?.verified) {
      verifiedPerson = null;
      droppedPersonReason = 'Person citation failed verification';
    } else if (!quoteMentionsTitle(verifiedPerson.person_quote, verifiedPerson.title)) {
      verifiedPerson = null;
      droppedPersonReason = 'Person citation quote does not mention buyer title';
    } else {
      citations.push({
        subject: 'person',
        sourceId: pSource.id,
        url: pSource.url,
        quote: pRes.quote,
        verified: true,
        verificationMethod: pRes.verificationMethod,
        verifiedAt: nowIso,
      });
    }
  }

  let verifiedSignal = candidate.signal;
  let droppedSignalReason: string | undefined;
  if (verifiedSignal) {
    const sSource = sourcesByUrl.get(verifiedSignal.source_url);
    const sRes = sSource
      ? verifyCitation({
          quote: verifiedSignal.quote,
          sourceText: sSource.text,
          url: sSource.url,
          fetchedAt: sSource.fetchedAt,
        })
      : null;
    if (!sSource || !sRes?.verified) {
      verifiedSignal = null;
      droppedSignalReason = 'Signal citation failed verification';
    } else {
      citations.push({
        subject: 'signal',
        sourceId: sSource.id,
        url: sSource.url,
        quote: sRes.quote,
        verified: true,
        verificationMethod: sRes.verificationMethod,
        verifiedAt: nowIso,
      });
    }
  }

  return {
    accepted: true,
    candidate: { ...candidate, person: verifiedPerson, signal: verifiedSignal },
    citations,
    ...(droppedPersonReason ? { droppedPersonReason } : {}),
    ...(droppedSignalReason ? { droppedSignalReason } : {}),
  };
}
