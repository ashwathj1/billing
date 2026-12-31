using System;
using System.Globalization;
using Newtonsoft.Json.Linq;
using Paytm.EDC.ECR;

class Program {
    static int Main() {
        var output = Console.Out;
        Console.SetOut(Console.Error);
        string id = "";
        try {
            var request = JObject.Parse(Console.ReadLine());
            id = (string)request["attemptId"];
            Guid.Parse(id);
            long amount = (long)request["amountPaise"];
            string merchant = (string)request["merchantId"];
            string port = (string)request["comPort"];
            if (amount <= 0 || String.IsNullOrWhiteSpace(merchant) || !System.Text.RegularExpressions.Regex.IsMatch(port ?? "", "^COM[0-9]+$")) throw new Exception();
            var sdk = new Payments();
            string response;
            if ((string)request["operation"] == "status") {
                response = sdk.Status(port,115200,0,8,1,0,merchant,id);
            } else if ((string)request["operation"] == "sale") {
                string mode = (string)request["mode"];
                if (mode != "UPI" && mode != "Card") throw new Exception();
                response = sdk.Sale(port,115200,0,8,1,0,merchant,id,mode == "Card" ? "CARD" : "UPI",amount.ToString(CultureInfo.InvariantCulture),"","","","","ALL");
            } else throw new Exception();
            var data = JObject.Parse(response);
            string state = "UNKNOWN";
            if ((string)data["orderId"] == id && (string)data["merchantId"] == merchant) {
                if ((string)data["statusCode"] == "101" && (string)data["amount"] == amount.ToString(CultureInfo.InvariantCulture)) state = "SUCCESS";
                if ((string)data["statusCode"] == "102") state = "DECLINED";
            }
            output.WriteLine(new JObject(new JProperty("attemptId",id),new JProperty("state",state),new JProperty("reference",(string)data["txnId"] ?? "")).ToString(Newtonsoft.Json.Formatting.None));
            return 0;
        } catch {
            output.WriteLine(new JObject(new JProperty("attemptId",id),new JProperty("state","UNKNOWN")).ToString(Newtonsoft.Json.Formatting.None));
            return 1;
        }
    }
}
