# Test files

Files 01 to 09 and 11 are **synthetic**. Every name and number in them is invented.
File 10 repeats one row of a public ministry permission ([source PDF](https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-probashi/2026/11/4703de43-f13a-4735-a46e-89821b546759.pdf)) so that you can see a real match.

We ran every file through the app's own reading and matching code. `backend/tests/test_samples.py` repeats that check.

| File | Where to use it | What you should see |
|---|---|---|
| `01-vietnam-offer-high-pay.png` | Check, Photo | Pay read as $345. The sample permission says $300, so the offer is $45 too high |
| `02-vietnam-contract-lower-pay.pdf` | Check, Add a contract, together with 01 | The contract pays $45 less than the offer |
| `03-malaysia-offer.pdf` | Check, Photo | Malaysia, MYR 1,700. No official row for this job, so nothing is called correct |
| `04-malaysia-contract-lower-pay.png` | Add a contract, together with 03 | The contract pays MYR 200 less. The papers also say 8 and 10 hours a day. The app shows both lines and leaves that for you to check |
| `05-broker-message-banglish-scam.txt` | Copy the text into Check | Strong warning: money today, bKash, no interview, guaranteed visa, secrecy, receipt later |
| `06-ordinary-offer-bangla.txt` | Copy the text into Check | MYR 1,700 and no warning sign. It checks for false alarms |
| `07-offer-without-pay.png` | Check, Photo | Qatar. Pay stays "not known". The app does not guess |
| `08-singapore-payslip-with-deduction.png` | Records, Payslip | Basic 2,000, deductions 450, net 1,900 SGD |
| `09-payment-receipt-bdt.png` | Records, Payments, receipt | BDT 8,500 is suggested. Nothing is added until you confirm |
| `10-official-permission-match.txt` | Copy the text into Check | Job, company and pay match the ministry's row. Official fee limit Tk 166,640 |
| `11-saudi-offer-phone-photo.jpg` | Check, Photo | A tilted, shaded photo. Saudi Arabia, SAR 1,000 |

The Photo button takes PNG, JPEG and PDF. Text files are for copy and paste.

To run the same checks automatically:

```sh
python -m unittest backend.tests.test_samples -v
```

Want a real document? Open any PDF in the "21 permissions" list on the `/docs` page and upload it. We do not copy those files into this repository.
