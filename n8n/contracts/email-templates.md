# Email templates (WF1 and WF2)

Plain, short, one action per email. `{{ }}` values come from the payload. All user-supplied strings are HTML-escaped in the Code node before building the HTML version.

## loan.requested (to owner)
Subject: {{otherParty.firstName}} wants to borrow your {{tool.name}}
> Hi {{recipient.firstName}},
> {{otherParty.firstName}} would like to borrow your {{tool.name}} from {{loan.startDate | date}} to {{loan.endDate | date}}.
> They may have left a note. Open LendLoop to read it and approve or decline: {{links.loan}}

## loan.approved (to borrower)
Subject: {{otherParty.firstName}} approved your request for the {{tool.name}}
> Hi {{recipient.firstName}},
> Good news: you can borrow the {{tool.name}} from {{loan.startDate | date}} to {{loan.endDate | date}}.
> Pickup details from {{otherParty.firstName}}: {{extra.handoffNote}}
> Loan details: {{links.loan}}

## loan.declined (to borrower)
Subject: Your request for the {{tool.name}} wasn't approved
> Hi {{recipient.firstName}},
> {{otherParty.firstName}} can't lend the {{tool.name}} for those dates. Open LendLoop to see if they left a reason or to find something similar: {{links.loan}}

## loan.cancelled (to the other party)
Subject: A request for the {{tool.name}} was cancelled
> Hi {{recipient.firstName}},
> The request for the {{tool.name}} ({{loan.startDate | date}} to {{loan.endDate | date}}) was cancelled. Nothing else to do. {{links.loan}}

## loan.returned (to borrower)
Subject: {{otherParty.firstName}} confirmed the {{tool.name}} is back
> Hi {{recipient.firstName}},
> Thanks for returning the {{tool.name}}. This loan is now closed. {{links.loan}}

## Overdue reminder (WF2, to borrower)
Subject: Reminder: the {{tool.name}} was due back on {{dueDate | date}}
> Hi {{borrower.firstName}},
> The {{tool.name}} was due back on {{dueDate | date}} ({{daysOverdue}} day(s) ago). Please return it to its owner, or open LendLoop if you need to sort something out: {{links.loan}}

## Ops alert (WF3)
Subject: [LendLoop] {{workflowName}} failed at {{nodeName}}
> Execution {{executionId}}: {{message}}
> {{executionUrl}}
