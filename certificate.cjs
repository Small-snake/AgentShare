'use strict'
const {execFileSync}=require('node:child_process')
const {createPrivateKey}=require('node:crypto')
const {join}=require('node:path')
const {isIPv4}=require('node:net')
const fs=require('node:fs')

// Windows PowerShell 5.1 and .NET Framework 4.7.2+. No trust-store changes.
function certificate(dir,ip){
  if(!isIPv4(ip)) throw Error('Expected IPv4')
  const cert=join(dir,'cert.pem'),key=join(dir,'key.pem')
  if(process.platform!=='win32'){
    execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','365',
      '-subj','/CN='+ip,'-addext','subjectAltName=IP:'+ip,'-keyout',key,'-out',cert],{stdio:'pipe'})
    return
  }
  const script=`
    $ErrorActionPreference='Stop'
    $rsa=[System.Security.Cryptography.RSACng]::new(2048)
    $req=[System.Security.Cryptography.X509Certificates.CertificateRequest]::new(
      'CN=${ip}',$rsa,[System.Security.Cryptography.HashAlgorithmName]::SHA256,
      [System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
    $san=[System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
    $san.AddIpAddress([System.Net.IPAddress]::Parse('${ip}'))
    $req.CertificateExtensions.Add($san.Build())
    $cert=$req.CreateSelfSigned([DateTimeOffset]::UtcNow.AddMinutes(-10),[DateTimeOffset]::UtcNow.AddDays(365))
    $p=$rsa.ExportParameters($true)
    $out=@{cert=[Convert]::ToBase64String($cert.RawData)}
    foreach ($name in 'Modulus','Exponent','D','P','Q','DP','DQ','InverseQ'){
      $out[$name]=[Convert]::ToBase64String($p.$name)
    }
    $out | ConvertTo-Json -Compress
  `
  const shell=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
  const out=JSON.parse(execFileSync(shell,['-NoProfile','-NonInteractive','-Command',script],{encoding:'utf8',stdio:['ignore','pipe','pipe']}))
  const jwk={kty:'RSA'}
  for(const [k,v] of Object.entries({n:'Modulus',e:'Exponent',d:'D',p:'P',q:'Q',dp:'DP',dq:'DQ',qi:'InverseQ'}))
    jwk[k]=Buffer.from(out[v],'base64').toString('base64url')
  const pem=createPrivateKey({key:jwk,format:'jwk'}).export({type:'pkcs8',format:'pem'})
  fs.writeFileSync(key,pem,{flag:'wx',mode:0o600})
  fs.writeFileSync(cert,'-----BEGIN CERTIFICATE-----\n'+out.cert.match(/.{1,64}/g).join('\n')+'\n-----END CERTIFICATE-----\n',{flag:'wx'})
}
module.exports={certificate}
