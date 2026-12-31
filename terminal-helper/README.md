# Paytm terminal helper

The host sends one JSON line on standard input with operation, attemptId, amountPaise, mode, merchantId and comPort. The helper returns one JSON line with the same attemptId, state and optional reference. A process failure or unreadable response leaves the payment unresolved. The host queries the saved attempt before retrying.

Build with `powershell -File terminal-helper/build.ps1`. The Windows package includes the helper and its runtime DLLs. The shop PC needs .NET Framework 4.8. Configure the merchant ID and COM port in the application. Simulator is the default and is identified on checkout.

The SDK and accompanying dependencies were downloaded from Paytm's linked repository. This implementation uses its Sale and Status methods, integer-paise amount strings, 115200 baud, 8 data bits, no parity, one stop bit and SDK debug logging disabled. Only a matching successful response confirms payment. Other uncertain responses stay pending. Physical device testing is outstanding. [Official repository](https://github.com/paytm/Paytm_EDC/tree/main/wired/netV4.0) · [Wired SDK documentation](https://www.paytmpayments.com/docs/pos-edc-wired-connection-wired-ecr-sdk)

The received library exposes a 15-argument Sale method. The helper is compiled against that downloaded binary. Its upstream filename is preserved in `vendor`, and the build also copies it to its assembly name `PaytmPayments.dll` for runtime loading.
