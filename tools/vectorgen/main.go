// Command vectorgen produces DKIM test vectors for gno/p/dkim.
//
// Every vector is signed with github.com/emersion/go-msgauth/dkim and then
// re-checked with go-msgauth's verifier, so the expected results do not depend
// on the Gno implementation under test. Where Cachet is deliberately stricter
// than go-msgauth (From alignment, an extra unsigned From), the vector records
// both verdicts and explains the difference.
//
// Usage:
//
//	cd tools/vectorgen && go run .
//
//go:debug rsa1024min=0
package main

import (
	"bytes"
	"crypto"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"flag"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/emersion/go-msgauth/dkim"
)

const (
	domain   = "example.com"
	testAddr = "g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m"
)

type key struct {
	selector string
	signer   crypto.Signer
	txt      string // DNS TXT record published for the selector
}

type vector struct {
	name        string
	note        string
	headers     string // what the verifier receives
	wantValid   bool
	wantFrom    string
	wantSubject string
	msgauthOK   bool // go-msgauth's verdict on the full message
}

var (
	keyDir = flag.String("keys", "testdata", "directory holding the fixed RSA test keys")
	out    = flag.String("out", "../../gno/p/dkim/vectors_test.gno", "output file")
	outR   = flag.String("out-realm", "../../gno/r/cachet/vectors_test.gno", "realm test vectors")
	outW   = flag.String("out-web", "../../web/lib/fixtures/vectors.json", "web test fixtures")
	outE   = flag.String("out-faucet", "../../gno/r/edufaucet/vectors_test.gno", "edufaucet test vectors")
	outV   = flag.String("out-vault", "../../gno/r/vault/vectors_test.gno", "vault test vectors")
	outX   = flag.String("out-escrow", "../../gno/r/escrow/vectors_test.gno", "escrow test vectors")
	outXW  = flag.String("out-escrow-web", "../../web/lib/fixtures/escrow.json", "escrow web test fixtures")
	keys   = map[string]*key{}
	extra  = map[string]string{} // selectors with no signer (revoked etc.)
)

var (
	signFor  = flag.String("sign-for", "", "print a signed, stripped header block whose Subject names this address, and exit")
	notify   = flag.String("notification", "", "print a signed GitHub-shaped notification .eml (merged, merged-html, comment) for the e2e tests, and exit")
	signFull = flag.Bool("full", false, "with -sign-for: print the whole signed message (an .eml) instead")
)

func main() {
	flag.Parse()
	loadKeys()
	if *notify != "" {
		fmt.Print(notificationEml(*notify))
		return
	}
	if *signFor != "" {
		msg := mail("Dev <dev@example.com>", "cachet:"+*signFor)
		signed := sign(msg, opts("rsa2048", dkim.CanonicalizationRelaxed, []string{"From", "To", "Subject", "Date", "Message-ID", "MIME-Version"}))
		if *signFull {
			fmt.Print("Received: from mail.example.com by mx.example.net\r\nX-Spam-Score: 0\r\n" + signed)
			return
		}
		hdr, _ := splitHeaderBlock(signed)
		fmt.Print(stripped("cli", vector{headers: hdr}).headers)
		return
	}

	var vs []vector
	add := func(v vector) { vs = append(vs, v) }

	std := []string{"From", "To", "Subject", "Date", "Message-ID", "MIME-Version"}
	relaxed := opts("rsa2048", dkim.CanonicalizationRelaxed, std)
	simple := opts("rsa2048", dkim.CanonicalizationSimple, std)

	// --- valid signatures -------------------------------------------------
	add(make1("rsa2048_relaxed", "RSA-2048, relaxed/relaxed: the Gmail shape", baseMsg(), relaxed, nil, true))
	add(make1("rsa2048_simple", "RSA-2048, simple/simple", baseMsg(), simple, nil, true))
	add(make1("rsa1024_relaxed", "RSA-1024 (GitHub uses a 1024-bit key)", baseMsg(), opts("rsa1024", dkim.CanonicalizationRelaxed, std), nil, true))
	add(make1("ed25519_relaxed", "Ed25519-SHA256 (RFC 8463)", baseMsg(), opts("ed", dkim.CanonicalizationRelaxed, std), nil, true))
	add(make1("ed25519_simple", "Ed25519-SHA256, simple/simple", baseMsg(), opts("ed", dkim.CanonicalizationSimple, std), nil, true))
	add(make1("folded_relaxed", "folded Subject and To with tabs and runs of spaces", foldedMsg(), relaxed, nil, true))
	add(make1("folded_simple", "folded headers under simple canonicalization", foldedMsg(), simple, nil, true))
	add(make1("mixedcase_relaxed", "mixed-case header names", mixedCaseMsg(), relaxed, nil, true))
	add(make1("mixedcase_simple", "mixed-case header names under simple", mixedCaseMsg(), simple, nil, true))
	add(make1("oversigned_from", "h= lists from twice (oversigning)", baseMsg(),
		opts("rsa2048", dkim.CanonicalizationRelaxed, append([]string{"From"}, std...)), nil, true))
	add(make1("missing_header_in_h", "h= lists reply-to, which is absent (null string)", baseMsg(),
		opts("rsa2048", dkim.CanonicalizationRelaxed, append(append([]string{}, std...), "Reply-To")), nil, true))
	add(make1("subdomain_from", "From is a subdomain of d=", withFrom(baseMsg(), "Alice <alice@mail.example.com>"), relaxed, nil, true))
	add(make1("with_body", "the body is present and must be ignored", baseMsg(), relaxed, keepBody, true))
	add(make1("bare_lf", "bare LF line endings are normalized to CRLF", baseMsg(), relaxed, bareLF, true))
	add(make1("tamper_unsigned", "an UNSIGNED header changed: still valid", baseMsg(), relaxed,
		replace("X-Mailer: cachet-vectorgen", "X-Mailer: something-else"), true))
	add(multiSig())
	add(stripped("stripped_relaxed", make1("", "", baseMsg(), relaxed, nil, true)))
	add(stripped("stripped_ed25519", make1("", "", baseMsg(), opts("ed", dkim.CanonicalizationRelaxed, std), nil, true)))
	add(stripped("stripped_oversigned", make1("", "", baseMsg(),
		opts("rsa2048", dkim.CanonicalizationSimple, append([]string{"From", "Subject"}, std...)), nil, true)))

	// --- invalid signatures ----------------------------------------------
	add(make1("tamper_subject", "one byte of the signed Subject changed", baseMsg(), relaxed,
		replace("Subject: cachet:"+testAddr, "Subject: cachet:"+testAddr[:len(testAddr)-1]+"x"), false))
	add(make1("tamper_from", "one byte of the signed From changed", baseMsg(), relaxed,
		replace("alice@example.com", "alicf@example.com"), false))
	add(make1("tamper_b", "one character of b= changed", baseMsg(), relaxed, flipB, false))
	add(make1("tamper_simple_whitespace", "extra space in a signed header under simple", baseMsg(), simple,
		replace("Subject: cachet:", "Subject:  cachet:"), false))
	add(make1("prepend_from", "an unsigned From added on top (Cachet rejects; RFC verifiers pass)", baseMsg(), relaxed,
		prepend("From: Mallory <mallory@example.com>\r\n"), false))
	add(make1("oversigned_prepend_from", "oversigned From blocks a prepended From", baseMsg(),
		opts("rsa2048", dkim.CanonicalizationRelaxed, append([]string{"From"}, std...)),
		prepend("From: Mallory <mallory@example.com>\r\n"), false))
	add(make1("misaligned_from", "From domain is not d= or below it", withFrom(baseMsg(), "Eve <eve@evil.test>"), relaxed, nil, false))
	add(make1("lookalike_from", "From domain only ends with d= as a string", withFrom(baseMsg(), "Eve <eve@notexample.com>"), relaxed, nil, false))
	add(make1("revoked_key", "the selector's key record has an empty p=", baseMsg(),
		opts("rsa2048", dkim.CanonicalizationRelaxed, std), retarget("rsa2048", "revoked"), false))
	add(make1("rsa512", "512-bit RSA key (below the 1024-bit minimum)", baseMsg(), opts("weak", dkim.CanonicalizationRelaxed, std), nil, false))
	add(make1("rsa_sha1", "a=rsa-sha1 is refused (RFC 8301)", baseMsg(), relaxed, replace("a=rsa-sha256", "a=rsa-sha1"), false))
	add(make1("unknown_selector", "no key for the selector", baseMsg(), relaxed, retarget("rsa2048", "nosuchkey"), false))
	add(make1("wrong_key", "key record belongs to a different key", baseMsg(), relaxed, retarget("rsa2048", "rsa2048b"), false))
	add(make1("ed25519_tamper", "Ed25519 signature over a changed Subject", baseMsg(), opts("ed", dkim.CanonicalizationRelaxed, std),
		replace("Subject: cachet:", "Subject: cachex:"), false))
	add(make1("expired_before_t", "x= is earlier than t=", baseMsg(), withExpiry(relaxed, time.Unix(1000000000, 0)), nil, false))
	add(make1("auid_outside_d", "i= is not under d=", baseMsg(), withAUID(relaxed, "alice@evil.test"), nil, false))
	add(make1("no_signature", "no DKIM-Signature header at all", baseMsg(), relaxed, dropSig, false))

	for _, v := range vs {
		if v.name == "" {
			log.Fatal("unnamed vector")
		}
	}
	writeGno(vs)
	log.Printf("wrote %d vectors to %s", len(vs), *out)
	rvs := writeRealmVectors()
	writeEscrowVectors()
	writeWebFixtures(vs, rvs)
}

// ---------------------------------------------------------------- messages

const body = "Hello from the Cachet test vectors.\r\n\r\nThis body is never sent on chain.\r\n"

func baseMsg() string {
	return "Received: from mx.example.com by mx.example.net; Tue, 8 Dec 2026 10:00:00 +0000\r\n" +
		"MIME-Version: 1.0\r\n" +
		"Date: Tue, 8 Dec 2026 10:00:00 +0000\r\n" +
		"Message-ID: <vectors-1@example.com>\r\n" +
		"Subject: cachet:" + testAddr + "\r\n" +
		"From: Alice Example <alice@example.com>\r\n" +
		"To: alice@example.com\r\n" +
		"X-Mailer: cachet-vectorgen\r\n" +
		"Content-Type: text/plain; charset=\"UTF-8\"\r\n" +
		"\r\n" + body
}

func foldedMsg() string {
	return "MIME-Version: 1.0\r\n" +
		"Date: Tue, 8 Dec 2026 10:00:00 +0000\r\n" +
		"Message-ID: <vectors-2@example.com>\r\n" +
		"Subject:   cachet:" + testAddr + "\r\n" +
		"\t   and a folded   continuation\t line  \r\n" +
		"From: \"Alice\r\n Example\" <alice@example.com>\r\n" +
		"To:\talice@example.com,\r\n" +
		"\tbob@example.com\r\n" +
		"\r\n" + body
}

func mixedCaseMsg() string {
	return "mime-version: 1.0\r\n" +
		"DATE: Tue, 8 Dec 2026 10:00:00 +0000\r\n" +
		"Message-Id: <vectors-3@example.com>\r\n" +
		"SUBJECT: cachet:" + testAddr + "\r\n" +
		"from: Alice Example <alice@example.com>\r\n" +
		"tO: alice@example.com\r\n" +
		"\r\n" + body
}

func withFrom(msg, from string) string {
	return strings.Replace(msg, "From: Alice Example <alice@example.com>", "From: "+from, 1)
}

// ---------------------------------------------------------------- signing

type signOpts struct {
	o   dkim.SignOptions
	sel string
}

func opts(sel string, c dkim.Canonicalization, h []string) signOpts {
	k := keys[sel]
	if k == nil {
		log.Fatalf("no key %q", sel)
	}
	return signOpts{sel: sel, o: dkim.SignOptions{
		Domain:                 domain,
		Selector:               sel,
		Signer:                 k.signer,
		HeaderCanonicalization: c,
		BodyCanonicalization:   c,
		HeaderKeys:             h,
	}}
}

func withExpiry(s signOpts, t time.Time) signOpts { s.o.Expiration = t; return s }
func withAUID(s signOpts, i string) signOpts      { s.o.Identifier = i; return s }

func sign(msg string, s signOpts) string {
	var buf bytes.Buffer
	o := s.o
	if err := dkim.Sign(&buf, strings.NewReader(msg), &o); err != nil {
		log.Fatalf("sign: %v", err)
	}
	return buf.String()
}

// mutation runs on the full signed message.
type mutation func(string) string

func replace(old, new string) mutation {
	return func(m string) string {
		if !strings.Contains(m, old) {
			log.Fatalf("mutation: %q not found", old)
		}
		return strings.Replace(m, old, new, 1)
	}
}

func prepend(h string) mutation { return func(m string) string { return h + m } }

func retarget(from, to string) mutation { return replace("s="+from+";", "s="+to+";") }

func flipB(m string) string {
	i := strings.Index(m, " b=")
	if i < 0 {
		i = strings.Index(m, ";b=")
	}
	if i < 0 {
		log.Fatal("no b= tag")
	}
	j := i + 3 + 10
	c := byte('A')
	if m[j] == 'A' {
		c = 'B'
	}
	return m[:j] + string(c) + m[j+1:]
}

func dropSig(m string) string {
	hs, rest := splitMsg(m)
	var keep []string
	for _, h := range hs {
		if !strings.HasPrefix(strings.ToLower(h), "dkim-signature:") {
			keep = append(keep, h)
		}
	}
	return strings.Join(keep, "") + rest
}

// Markers for post-processing that changes what the verifier receives but not
// the message go-msgauth checks.
var (
	keepBody mutation = func(m string) string { return m }
	bareLF   mutation = func(m string) string { return m }
)

func make1(name, note, msg string, s signOpts, mut mutation, want bool) vector {
	signed := sign(msg, s)
	if mut != nil {
		signed = mut(signed)
	}
	hdr, _ := splitHeaderBlock(signed)
	headers := hdr
	switch {
	case isSame(mut, keepBody):
		headers = signed
	case isSame(mut, bareLF):
		headers = strings.ReplaceAll(hdr, "\r\n", "\n")
	}
	v := vector{
		name: name, note: note, headers: headers, wantValid: want,
		msgauthOK: msgauthVerify(signed),
	}
	if want {
		v.wantFrom, v.wantSubject = expectFromSubject(msg)
	}
	checkAgreement(v)
	return v
}

func isSame(a, b mutation) bool {
	return a != nil && b != nil && fmt.Sprintf("%p", a) == fmt.Sprintf("%p", b)
}

// multiSig builds a message carrying ARC headers and two DKIM signatures: the
// top one (added last) is from a domain with no published key, the second is
// ours. The verifier has to skip the first.
func multiSig() vector {
	msg := "ARC-Seal: i=1; a=rsa-sha256; t=1765188000; cv=none; d=google.com; s=arc-20240605; b=AAAA\r\n" +
		"ARC-Message-Signature: i=1; a=rsa-sha256; c=relaxed/relaxed; d=google.com; s=arc-20240605; h=from:subject; bh=AAAA; b=AAAA\r\n" +
		baseMsg()
	signed := sign(msg, opts("rsa2048", dkim.CanonicalizationRelaxed, []string{"From", "To", "Subject", "Date", "Message-ID", "MIME-Version"}))
	other := opts("rsa2048b", dkim.CanonicalizationRelaxed, []string{"From", "Subject"})
	other.o.Domain = "relay.example.net"
	signed = sign(signed, other)
	hdr, _ := splitHeaderBlock(signed)
	v := vector{
		name: "multi_sig", note: "two DKIM-Signatures plus ARC headers; the first has no known key",
		headers: hdr, wantValid: true, msgauthOK: msgauthVerify(signed),
	}
	v.wantFrom, v.wantSubject = expectFromSubject(msg)
	checkAgreement(v)
	return v
}

// stripped reduces a vector to what the web client submits: only the header
// instances named by the first DKIM-Signature's h= (picked bottom-up) and that
// DKIM-Signature, in their original order and bytes. This is the reference
// behavior for web/lib/eml.ts.
func stripped(name string, v vector) vector {
	hs, _ := splitMsg(v.headers + "\r\n")
	sigIdx := -1
	for i, h := range hs {
		if strings.HasPrefix(strings.ToLower(h), "dkim-signature:") {
			sigIdx = i
			break
		}
	}
	if sigIdx < 0 {
		log.Fatal("stripped: no signature")
	}
	hlist := tagValue(hs[sigIdx], "h")
	keep := map[int]bool{sigIdx: true}
	used := map[int]bool{}
	for _, n := range strings.Split(hlist, ":") {
		n = strings.ToLower(strings.TrimSpace(n))
		for i := len(hs) - 1; i >= 0; i-- {
			if used[i] || i == sigIdx {
				continue
			}
			if strings.ToLower(strings.TrimSpace(hs[i][:strings.IndexByte(hs[i], ':')])) == n {
				used[i], keep[i] = true, true
				break
			}
		}
	}
	var b strings.Builder
	for i, h := range hs {
		if keep[i] {
			b.WriteString(h)
		}
	}
	v.name = name
	v.note = "only the signed headers and the DKIM-Signature, as the web client sends them"
	v.headers = b.String()
	return v
}

func tagValue(h, tag string) string {
	val := h[strings.IndexByte(h, ':')+1:]
	val = strings.NewReplacer("\r\n", "", " ", "", "\t", "").Replace(val)
	for _, p := range strings.Split(val, ";") {
		if k, v, ok := strings.Cut(p, "="); ok && k == tag {
			return v
		}
	}
	return ""
}

// ---------------------------------------------------------------- verification

func lookupTXT(name string) ([]string, error) {
	sel, d, ok := strings.Cut(name, "._domainkey.")
	if !ok {
		return nil, fmt.Errorf("bad query %q", name)
	}
	if d != domain && d != "relay.example.net" {
		return nil, fmt.Errorf("no such domain %q", d)
	}
	if d == "relay.example.net" {
		return nil, fmt.Errorf("no key published for %q", name)
	}
	if k, ok := keys[sel]; ok {
		return []string{k.txt}, nil
	}
	if t, ok := extra[sel]; ok {
		return []string{t}, nil
	}
	return nil, fmt.Errorf("no key %q", name)
}

// msgauthVerify reports whether go-msgauth accepts at least one signature by
// example.com on the full message.
func msgauthVerify(m string) bool {
	vs, err := dkim.VerifyWithOptions(strings.NewReader(m), &dkim.VerifyOptions{LookupTXT: lookupTXT})
	if err != nil {
		return false
	}
	for _, v := range vs {
		if v.Err == nil && v.Domain == domain {
			return true
		}
	}
	return false
}

// checkAgreement fails loudly when go-msgauth disagrees with the expected
// result, except for the cases where Cachet is stricter on purpose.
func checkAgreement(v vector) {
	stricter := map[string]bool{
		"prepend_from":    true, // RFC verifiers pass; Cachet refuses a duplicate unsigned From
		"misaligned_from": true, // DKIM itself does not require alignment
		"lookalike_from":  true,
		"auid_outside_d":  false,
	}
	if v.wantValid == v.msgauthOK {
		return
	}
	if !v.wantValid && stricter[v.name] {
		return
	}
	log.Fatalf("vector %s: want valid=%v but go-msgauth says %v", v.name, v.wantValid, v.msgauthOK)
}

func expectFromSubject(msg string) (from, subject string) {
	hs, _ := splitMsg(msg)
	for _, h := range hs {
		name, val, _ := strings.Cut(h, ":")
		val = unfold(val)
		switch strings.ToLower(name) {
		case "from":
			if i := strings.LastIndexByte(val, '<'); i >= 0 {
				val = val[i+1 : strings.IndexByte(val, '>')]
			}
			from = strings.ToLower(strings.TrimSpace(val))
		case "subject":
			subject = val
		}
	}
	return
}

// unfold mirrors Result.Header: remove CRLF, collapse WSP runs, trim.
func unfold(v string) string {
	v = strings.ReplaceAll(v, "\r\n", "")
	v = strings.ReplaceAll(v, "\t", " ")
	for strings.Contains(v, "  ") {
		v = strings.ReplaceAll(v, "  ", " ")
	}
	return strings.TrimSpace(v)
}

// ---------------------------------------------------------------- helpers

func splitHeaderBlock(m string) (hdr, body string) {
	i := strings.Index(m, "\r\n\r\n")
	if i < 0 {
		return m, ""
	}
	return m[:i+2], m[i+4:]
}

// splitMsg returns raw header fields (each ending in CRLF) and the rest.
func splitMsg(m string) ([]string, string) {
	hdr, rest := splitHeaderBlock(m)
	var hs []string
	for _, line := range strings.SplitAfter(hdr, "\r\n") {
		if line == "" {
			continue
		}
		if (line[0] == ' ' || line[0] == '\t') && len(hs) > 0 {
			hs[len(hs)-1] += line
			continue
		}
		hs = append(hs, line)
	}
	if rest != "" {
		rest = "\r\n" + rest
	}
	return hs, rest
}

func loadKeys() {
	keys["rsa2048"] = rsaKey("rsa2048", 2048)
	keys["rsa2048b"] = rsaKey("rsa2048b", 2048)
	keys["rsa1024"] = rsaKey("rsa1024", 1024)
	keys["weak"] = rsaKey("weak", 512)
	seed := sha256.Sum256([]byte("cachet ed25519 test key"))
	edPriv := ed25519.NewKeyFromSeed(seed[:])
	keys["ed"] = &key{selector: "ed", signer: edPriv,
		txt: "v=DKIM1; k=ed25519; p=" + base64.StdEncoding.EncodeToString(edPriv.Public().(ed25519.PublicKey))}
	extra["revoked"] = "v=DKIM1; k=rsa; p="
	// rsa2048b's key published under rsa2048's name lets "wrong_key" fail.
	// (Handled by retargeting the signature's s= to rsa2048b.)
}

func rsaKey(name string, bits int) *key {
	path := filepath.Join(*keyDir, name+".pem")
	var priv *rsa.PrivateKey
	if b, err := os.ReadFile(path); err == nil {
		blk, _ := pem.Decode(b)
		if blk == nil {
			log.Fatalf("%s: no PEM block", path)
		}
		priv, err = x509.ParsePKCS1PrivateKey(blk.Bytes)
		if err != nil {
			log.Fatalf("%s: %v", path, err)
		}
	} else {
		priv, err = rsa.GenerateKey(rand.Reader, bits)
		if err != nil {
			log.Fatalf("generate %s: %v", name, err)
		}
		if err := os.MkdirAll(*keyDir, 0o755); err != nil {
			log.Fatal(err)
		}
		pemBytes := pem.EncodeToMemory(&pem.Block{Type: "RSA PRIVATE KEY", Bytes: x509.MarshalPKCS1PrivateKey(priv)})
		if err := os.WriteFile(path, pemBytes, 0o644); err != nil {
			log.Fatal(err)
		}
	}
	spki, err := x509.MarshalPKIXPublicKey(&priv.PublicKey)
	if err != nil {
		log.Fatal(err)
	}
	return &key{selector: name, signer: priv, txt: "v=DKIM1; k=rsa; p=" + base64.StdEncoding.EncodeToString(spki)}
}

// ---------------------------------------------------------------- output

func writeGno(vs []vector) {
	var b strings.Builder
	b.WriteString("// Code generated by tools/vectorgen. DO NOT EDIT.\n")
	b.WriteString("// Signed and cross-checked with github.com/emersion/go-msgauth/dkim.\n\n")
	b.WriteString("package dkim\n\n")
	b.WriteString("type vector struct {\n\tname        string\n\tnote        string\n\theaders     string\n\twantValid   bool\n\twantFrom    string\n\twantSubject string\n\tmsgauthOK   bool\n}\n\n")
	b.WriteString("// testKeys maps \"domain/selector\" to the published TXT record.\n")
	b.WriteString("var testKeys = map[string]string{\n")
	for _, sel := range []string{"rsa2048", "rsa2048b", "rsa1024", "weak", "ed"} {
		fmt.Fprintf(&b, "\t%s: %s,\n", strconv.Quote(domain+"/"+sel), strconv.Quote(keys[sel].txt))
	}
	fmt.Fprintf(&b, "\t%s: %s,\n", strconv.Quote(domain+"/revoked"), strconv.Quote(extra["revoked"]))
	b.WriteString("}\n\n")
	b.WriteString("var vectors = []vector{\n")
	for _, v := range vs {
		b.WriteString("\t{\n")
		fmt.Fprintf(&b, "\t\tname:        %s,\n", strconv.Quote(v.name))
		fmt.Fprintf(&b, "\t\tnote:        %s,\n", strconv.Quote(v.note))
		fmt.Fprintf(&b, "\t\theaders:     %s,\n", quoteLines(v.headers))
		fmt.Fprintf(&b, "\t\twantValid:   %v,\n", v.wantValid)
		fmt.Fprintf(&b, "\t\twantFrom:    %s,\n", strconv.Quote(v.wantFrom))
		fmt.Fprintf(&b, "\t\twantSubject: %s,\n", strconv.Quote(v.wantSubject))
		fmt.Fprintf(&b, "\t\tmsgauthOK:   %v,\n", v.msgauthOK)
		b.WriteString("\t},\n")
	}
	b.WriteString("}\n")
	if err := os.WriteFile(*out, []byte(b.String()), 0o644); err != nil {
		log.Fatal(err)
	}
}

// quoteLines writes a multi-line string as concatenated quoted lines.
func quoteLines(s string) string {
	parts := strings.SplitAfter(s, "\n")
	var q []string
	for _, p := range parts {
		if p != "" {
			q = append(q, strconv.Quote(p))
		}
	}
	if len(q) == 0 {
		return `""`
	}
	return strings.Join(q, " +\n\t\t\t")
}

// ---------------------------------------------------------------- realm vectors

// Addresses from gno.land/p/nt/testutils TestAddress("alice") etc.
const (
	addrAlice = "g1v9kxjcm9ta047h6lta047h6lta047h6lzd40gh"
	addrBob   = "g1vfhkyh6lta047h6lta047h6lta047h6l03vdhu"
	addrCarol = "g1vdshymmvta047h6lta047h6lta047h6l2asz94"
)

func mail(from, subject string) string {
	return "MIME-Version: 1.0\r\n" +
		"Date: Tue, 8 Dec 2026 10:00:00 +0000\r\n" +
		"Message-ID: <realm-" + strconv.Itoa(len(from)+len(subject)) + "@example.com>\r\n" +
		"Subject: " + subject + "\r\n" +
		"From: " + from + "\r\n" +
		"To: " + from + "\r\n" +
		"X-Mailer: cachet-vectorgen\r\n" +
		"\r\n" + body
}

type realmVec struct{ name, headers, full string }

func writeRealmVectors() []realmVec {
	std := []string{"From", "To", "Subject", "Date", "Message-ID", "MIME-Version"}
	rsa := opts("rsa2048", dkim.CanonicalizationRelaxed, std)
	ed := opts("ed", dkim.CanonicalizationRelaxed, std)
	uni := opts("rsa1024", dkim.CanonicalizationRelaxed, std)
	uni.o.Domain, uni.o.Selector = "uni.edu", "s1"
	noSubj := opts("rsa2048", dkim.CanonicalizationRelaxed, []string{"From", "To", "Date"})

	type rv struct{ name, headers, full string }
	var vs []rv
	addv := func(name, msg string, o signOpts, mut mutation) {
		signed := sign(msg, o)
		if mut != nil {
			signed = mut(signed)
		}
		hdr, _ := splitHeaderBlock(signed)
		vs = append(vs, rv{name, stripped(name, vector{headers: hdr}).headers, signed})
	}
	addv("alice", mail("Alice <alice@example.com>", "cachet:"+addrAlice), rsa, nil)
	addv("alice_ed25519", mail("Alice <alice@example.com>", "cachet:"+addrAlice), ed, nil)
	addv("alice_upper", mail("Alice <Alice@Example.COM>", "Fwd: cachet:"+addrAlice+" (claim)"), rsa, nil)
	addv("bob", mail("Bob <bob@mail.example.com>", "cachet:"+addrBob), rsa, nil)
	addv("carol_edu", mail("Carol <carol@cs.uni.edu>", "cachet:"+addrCarol), uni, nil)
	addv("carol_edu_bob", mail("Carol <carol@cs.uni.edu>", "cachet:"+addrBob), uni, nil) // the same mailbox, for a second wallet
	addv("alice_names_bob", mail("Alice <alice@example.com>", "cachet:"+addrBob), rsa, nil)
	addv("alice_tampered", mail("Alice <alice@example.com>", "cachet:"+addrBob), rsa,
		replace("Subject: cachet:"+addrBob, "Subject: cachet:"+addrAlice))
	addv("alice_no_subject", mail("Alice <alice@example.com>", "cachet:"+addrAlice), noSubj, nil)
	// Alice's out-of-office answering a message Bob sent with the subject "cachet:<bob>".
	addv("alice_autoreply_bob", mail("Alice <alice@example.com>", "Automatic reply: cachet:"+addrBob), rsa, nil)

	var b strings.Builder
	b.WriteString("// Code generated by tools/vectorgen. DO NOT EDIT.\n\n")
	b.WriteString("package cachet\n\n")
	b.WriteString("const (\n")
	fmt.Fprintf(&b, "\tvecAlice = address(%q)\n\tvecBob   = address(%q)\n\tvecCarol = address(%q)\n)\n\n", addrAlice, addrBob, addrCarol)
	b.WriteString("// vecKeys: domain, selector, TXT record.\n")
	b.WriteString("var vecKeys = [][3]string{\n")
	fmt.Fprintf(&b, "\t{%q, %q, %s},\n", domain, "rsa2048", strconv.Quote(keys["rsa2048"].txt))
	fmt.Fprintf(&b, "\t{%q, %q, %s},\n", domain, "ed", strconv.Quote(keys["ed"].txt))
	fmt.Fprintf(&b, "\t{%q, %q, %s},\n", "uni.edu", "s1", strconv.Quote(keys["rsa1024"].txt))
	b.WriteString("}\n\n")
	b.WriteString("var vecMail = map[string]string{\n")
	for _, v := range vs {
		fmt.Fprintf(&b, "\t%q: %s,\n", v.name, quoteLines(v.headers))
	}
	b.WriteString("}\n")
	if err := os.WriteFile(*outR, []byte(b.String()), 0o644); err != nil {
		log.Fatal(err)
	}
	log.Printf("wrote %d realm vectors to %s", len(vs), *outR)

	// The edufaucet demo needs Carol's university email, and the same mailbox
	// naming a second wallet (Bob's) to show the weekly limit follows the mailbox.
	var e strings.Builder
	e.WriteString("// Code generated by tools/vectorgen. DO NOT EDIT.\n\n")
	e.WriteString("package edufaucet\n\n")
	fmt.Fprintf(&e, "const (\n\tvecCarol = address(%q)\n\tvecBob   = address(%q)\n)\n\n", addrCarol, addrBob)
	fmt.Fprintf(&e, "const uniKeyTXT = %s\n\n", strconv.Quote(keys["rsa1024"].txt))
	for _, v := range vs {
		if v.name == "carol_edu" {
			fmt.Fprintf(&e, "const carolMail = %s\n", quoteLines(v.headers))
		}
		if v.name == "carol_edu_bob" {
			fmt.Fprintf(&e, "\nconst carolMailForBob = %s\n", quoteLines(v.headers))
		}
	}
	if err := os.WriteFile(*outE, []byte(e.String()), 0o644); err != nil {
		log.Fatal(err)
	}
	// The vault reuses the realm emails: Alice's mailbox recovering to Bob's
	// wallet, plus the attack cases.
	var w strings.Builder
	w.WriteString("// Code generated by tools/vectorgen. DO NOT EDIT.\n\n")
	w.WriteString("package vault\n\n")
	w.WriteString("const (\n")
	fmt.Fprintf(&w, "\tvecAlice = address(%q)\n\tvecBob   = address(%q)\n\tvecCarol = address(%q)\n)\n\n", addrAlice, addrBob, addrCarol)
	fmt.Fprintf(&w, "const exampleKeyTXT = %s\n\n", strconv.Quote(keys["rsa2048"].txt))
	w.WriteString("var vecMail = map[string]string{\n")
	for _, v := range vs {
		switch v.name {
		case "alice", "alice_names_bob", "alice_tampered", "alice_no_subject", "alice_autoreply_bob", "bob":
			fmt.Fprintf(&w, "\t%q: %s,\n", v.name, quoteLines(v.headers))
		}
	}
	w.WriteString("}\n")
	if err := os.MkdirAll(filepath.Dir(*outV), 0o755); err != nil {
		log.Fatal(err)
	}
	if err := os.WriteFile(*outV, []byte(w.String()), 0o644); err != nil {
		log.Fatal(err)
	}

	var out []realmVec
	for _, v := range vs {
		out = append(out, realmVec{v.name, v.headers, v.full})
	}
	return out
}

// writeWebFixtures emits the same vectors as JSON for web/lib tests: the
// DKIM vectors for the TypeScript verifier, and full messages with their
// expected stripped form for the .eml stripper.
func writeWebFixtures(vs []vector, rvs []realmVec) {
	type dv struct {
		Name        string `json:"name"`
		Headers     string `json:"headers"`
		WantValid   bool   `json:"wantValid"`
		WantFrom    string `json:"wantFrom"`
		WantSubject string `json:"wantSubject"`
	}
	type sv struct {
		Name     string `json:"name"`
		Full     string `json:"full"`
		Stripped string `json:"stripped"`
	}
	f := struct {
		Keys  map[string]string `json:"keys"`
		DKIM  []dv              `json:"dkim"`
		Strip []sv              `json:"strip"`
	}{Keys: map[string]string{}}
	for _, sel := range []string{"rsa2048", "rsa2048b", "rsa1024", "weak", "ed"} {
		f.Keys[domain+"/"+sel] = keys[sel].txt
	}
	f.Keys[domain+"/revoked"] = extra["revoked"]
	f.Keys["uni.edu/s1"] = keys["rsa1024"].txt
	for _, v := range vs {
		f.DKIM = append(f.DKIM, dv{v.name, v.headers, v.wantValid, v.wantFrom, v.wantSubject})
	}
	for _, v := range rvs {
		f.Strip = append(f.Strip, sv{v.name, v.full, v.headers})
	}
	b, err := json.MarshalIndent(f, "", "  ")
	if err != nil {
		log.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Dir(*outW), 0o755); err != nil {
		log.Fatal(err)
	}
	if err := os.WriteFile(*outW, b, 0o644); err != nil {
		log.Fatal(err)
	}
	log.Printf("wrote web fixtures to %s", *outW)
}

// ---------------------------------------------------------------- escrow

// notification builds a GitHub-shaped notification email. The escrow realm
// checks its body, so unlike the other vectors the body matters here.
func notification(subject, msgID, body string, extra ...string) string {
	h := "MIME-Version: 1.0\r\n" +
		"Date: Tue, 8 Dec 2026 10:00:00 +0000\r\n" +
		"Message-ID: " + msgID + "\r\n" +
		"Subject: " + subject + "\r\n" +
		"From: Acme Widgets <notifications@example.com>\r\n" +
		"To: acme/widgets <widgets@noreply.example.com>\r\n" +
		"Content-Type: text/plain; charset=UTF-8\r\n"
	for _, e := range extra {
		h += e + "\r\n"
	}
	return h + "\r\n" + body
}

func writeEscrowVectors() {
	std := []string{"From", "To", "Subject", "Date", "Message-ID", "MIME-Version", "Content-Type"}
	relaxed := opts("rsa2048", dkim.CanonicalizationRelaxed, std)
	simple := opts("rsa2048", dkim.CanonicalizationSimple, std)
	noMsgID := opts("rsa2048", dkim.CanonicalizationRelaxed, []string{"From", "To", "Subject", "Date"})

	const subj = "Re: [acme/widgets] Add widgets (PR #7)"
	const event = "<acme/widgets/pull/7/issue_event/123456@example.com>"
	footer := "\r\n\r\n\u2014\r\nReply to this email directly, view it on GitHub:\r\n" +
		"https://example.com/acme/widgets/pull/7#event-123456\r\nYou are receiving this because you authored the thread.\r\n"
	merged := "Merged #7 into main." + footer

	type ev struct{ name, headers, body string }
	var vs []ev
	add := func(name, msg string, o signOpts, mut mutation) {
		signed := sign(msg, o)
		if mut != nil {
			signed = mut(signed)
		}
		hdr, body := splitHeaderBlock(signed)
		vs = append(vs, ev{name, stripped(name, vector{headers: hdr}).headers, body})
	}
	add("merged", notification(subj, event, merged), relaxed, nil)
	add("merged_simple", notification(subj, event, merged+"\r\n\r\n"), simple, nil) // trailing blank lines are ignored
	add("merged_qp", notification(subj, event, "Merged #7 into=\r\n main."+footer, "Content-Transfer-Encoding: quoted-printable"), relaxed, nil)
	add("merged_spaces", notification(subj, event, "Merged   #7 into main.  \t"+footer), relaxed, nil)
	// A comment whose text imitates the merge event: same thread, but a comment's Message-ID.
	add("comment", notification(subj, "<acme/widgets/pull/7/c789@example.com>", merged), relaxed, nil)
	add("closed", notification(subj, event, "Closed #7."+footer), relaxed, nil)
	add("other_pr", notification("Re: [acme/widgets] Other (PR #8)", "<acme/widgets/pull/8/issue_event/9@example.com>", "Merged #8 into main."+footer), relaxed, nil)
	add("tampered_body", notification(subj, event, merged), relaxed, replace("you authored", "you Authored"))
	add("msgid_unsigned", notification(subj, event, merged), noMsgID, nil)
	// The GitHub user "xacme" merges their own PR #7 in xacme/widgets, titled "[acme/widgets] fix".
	add("lookalike", notification("Re: [xacme/widgets] [acme/widgets] fix (PR #7)",
		"<xacme/widgets/pull/7/issue_event/999@example.com>", merged), relaxed, nil)
	// A long Subject folded by the sender's mailer, in the middle of "(PR #7)".
	add("merged_folded", notification("Re: [acme/widgets] Add widgets (PR\r\n #7)", event, merged), relaxed, nil)

	var w strings.Builder
	w.WriteString("// Code generated by tools/vectorgen. DO NOT EDIT.\n\n")
	w.WriteString("package escrow\n\n")
	fmt.Fprintf(&w, "const (\n\tvecAlice = address(%q)\n\tvecBob   = address(%q)\n)\n\n", addrAlice, addrBob)
	fmt.Fprintf(&w, "const exampleKeyTXT = %s\n\n", strconv.Quote(keys["rsa2048"].txt))
	w.WriteString("// vecMail: stripped signed headers, and the raw body.\n")
	w.WriteString("var vecMail = map[string][2]string{\n")
	for _, v := range vs {
		fmt.Fprintf(&w, "\t%q: {%s, %s},\n", v.name, quoteLines(v.headers), quoteLines(v.body))
	}
	w.WriteString("}\n")
	if err := os.MkdirAll(filepath.Dir(*outX), 0o755); err != nil {
		log.Fatal(err)
	}
	if err := os.WriteFile(*outX, []byte(w.String()), 0o644); err != nil {
		log.Fatal(err)
	}
	log.Printf("wrote %d escrow vectors to %s", len(vs), *outX)

	// The browser canonicalizes bodies before Release; check it against the same mail.
	type webEv struct {
		Name    string `json:"name"`
		Headers string `json:"headers"`
		Body    string `json:"body"`
	}
	var web []webEv
	for _, v := range vs {
		web = append(web, webEv{v.name, v.headers, v.body})
	}
	j, err := json.MarshalIndent(web, "", "  ")
	if err != nil {
		log.Fatal(err)
	}
	if err := os.WriteFile(*outXW, append(j, '\n'), 0o644); err != nil {
		log.Fatal(err)
	}
}

// notificationEml is a full signed message for the escrow e2e test: PR #7 of
// acme/widgets merged (optionally with a GitHub-sized HTML part), or a
// comment imitating it.
func notificationEml(kind string) string {
	std := []string{"From", "To", "Subject", "Date", "Message-ID", "MIME-Version", "Content-Type"}
	o := opts("rsa2048", dkim.CanonicalizationRelaxed, std)
	const subj = "Re: [acme/widgets] Add widgets (PR #7)"
	event := "<acme/widgets/pull/7/issue_event/123456@example.com>"
	text := "Merged #7 into main.\r\n\r\n\u2014\r\nReply to this email directly, view it on GitHub:\r\n" +
		"https://example.com/acme/widgets/pull/7#event-123456\r\nYou are receiving this because you authored the thread.\r\n"
	switch kind {
	case "merged":
		return sign(notification(subj, event, text), o)
	case "comment":
		return sign(notification(subj, "<acme/widgets/pull/7/c789@example.com>", text), o)
	case "merged-html":
		var html strings.Builder
		html.WriteString("<p></p>\r\n<p>Merged <a class=3D\"issue-link js-issue-link\" href=3D\"https://example.com/acme/widget=\r\ns/pull/7\">#7</a> into main.</p>\r\n")
		for html.Len() < 9000 {
			html.WriteString("<p style=3D\"font-size:small;-webkit-text-size-adjust:none;color:#666;\">&mda=\r\nsh;<br />Reply to this email directly, <a href=3D\"https://example.com/acme/=\r\nwidgets/pull/7#event-123456\">view it on GitHub</a>.</p>\r\n")
		}
		body := "--b1\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 7bit\r\n\r\n" + text +
			"\r\n--b1\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n" + html.String() +
			"\r\n--b1--\r\n"
		msg := strings.Replace(notification(subj, event, body), "Content-Type: text/plain; charset=UTF-8", "Content-Type: multipart/alternative; boundary=b1", 1)
		return sign(msg, o)
	}
	log.Fatalf("unknown notification %q", kind)
	return ""
}
