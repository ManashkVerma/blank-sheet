# BlankSheet Terraform (AWS ECS Fargate)

This directory provisions the AWS infrastructure to run **BlankSheet** on **Amazon ECS Fargate** behind an **Application Load Balancer**, with **ECR**, **Secrets Manager**, **CloudWatch Logs**, and **CPU-based Auto Scaling**.

## Resources Provisioned
- **Amazon ECR** (`aws_ecr_repository`) with scan-on-push and a 10-image lifecycle policy
- **AWS Secrets Manager** (`aws_secretsmanager_secret`) for `DATABASE_URL`, `GEMINI_API_KEY`, and `CLERK_SECRET_KEY`
- **IAM Roles** (`ecsTaskExecutionRole` with scoped Secrets Manager access + dedicated task role)
- **Application Load Balancer & Security Groups** with `/api/health` target group health checks
- **ECS Fargate Cluster, Task Definition & Service** with Container Insights, CloudWatch Logs, and CPU target-tracking auto scaling

## Usage
```bash
cd terraform
terraform init
terraform plan -var="clerk_publishable_key=pk_test_..."
terraform apply -var="clerk_publishable_key=pk_test_..."
```
